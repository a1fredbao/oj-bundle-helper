import { spawnSync } from "node:child_process";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { transformCpp } from "../src/cpp";
import { minifyCpp } from "../src/cpp/minifier";
import { listCppFixtures } from "./cpp-fixture-changes";

type Compiler = "clang" | "gcc";
type CompileOptions = {
	standard?: "c++14" | "c++20" | "c++23";
	skip?: Partial<Record<Compiler, string>>;
};

const root = path.resolve(import.meta.dir, "..");

function compileOptions(directory: string): CompileOptions {
	const file = path.join(directory, "compile.json");
	if (!existsSync(file)) return {};
	const options: CompileOptions = JSON.parse(readFileSync(file, "utf8"));
	if (
		options.standard &&
		!["c++14", "c++20", "c++23"].includes(options.standard)
	) {
		throw new Error(`Unsupported C++ standard in ${file}`);
	}
	for (const [compiler, reason] of Object.entries(options.skip ?? {})) {
		if (
			!["clang", "gcc"].includes(compiler) ||
			typeof reason !== "string" ||
			!reason.trim()
		) {
			throw new Error(`Invalid compiler exclusion in ${file}`);
		}
	}
	return options;
}

export async function checkCppFixtures(
	compiler: string,
	fixtures: readonly string[],
): Promise<void> {
	if (fixtures.length === 0) {
		console.log("No affected C++ fixtures; skipping compilation.");
		return;
	}
	const version = spawnSync(compiler, ["--version"], { encoding: "utf8" });
	if (version.error) throw version.error;
	if (version.status !== 0) throw new Error(version.stderr);
	let family: Compiler;
	if (/clang/i.test(version.stdout)) {
		family = "clang";
	} else if (/(?:gcc|g\+\+|Free Software Foundation)/i.test(version.stdout)) {
		family = "gcc";
	} else {
		throw new Error("Only Clang and GCC are supported.");
	}
	console.log(version.stdout.split("\n")[0]);

	const available = new Set(listCppFixtures(root));
	const temporary = mkdtempSync(path.join(tmpdir(), "oj-cpp-fixtures-"));
	let compilations = 0;
	let failures = 0;
	let skipped = 0;
	try {
		for (const fixture of fixtures) {
			if (!available.has(fixture))
				throw new Error(`Unknown fixture: ${fixture}`);
			const directory = path.join(root, "src/test/fixtures", fixture);
			const options = compileOptions(directory);
			const reason = options.skip?.[family];
			if (reason) {
				console.log(`SKIP ${fixture}: ${reason}`);
				skipped++;
				continue;
			}
			const input = path.join(directory, "in.cpp");
			const expected = path.join(directory, "out.cpp");
			const actual = path.join(temporary, `${fixture}.cpp`);
			const source = readFileSync(input, "utf8");
			writeFileSync(actual, await minifyCpp(source));
			const variants = [
				["input", input],
				["expected", expected],
				["minified", actual],
			];
			const renamed = path.join(directory, "renamed.cpp");
			if (existsSync(renamed)) {
				variants.push(["expected renamed", renamed]);
				for (const minify of [true, false]) {
					const result = await transformCpp(source, { minify });
					if (result.warnings.length > 0) {
						throw new Error(`${fixture}: ${result.warnings.join("; ")}`);
					}
					const label = minify ? "renamed and minified" : "renamed";
					const file = path.join(temporary, `${fixture}-renamed-${minify}.cpp`);
					writeFileSync(file, result.code);
					variants.push([label, file]);
				}
			}
			for (const [label, file] of variants) {
				const result = spawnSync(
					compiler,
					[
						`-std=${options.standard ?? "c++20"}`,
						"-fsyntax-only",
						"-iquote",
						directory,
						file,
					],
					{ encoding: "utf8", timeout: 30_000, cwd: directory },
				);
				compilations++;
				if (result.error || result.status !== 0) {
					failures++;
					console.error(`FAIL ${fixture} (${label})`);
					console.error(result.error?.message ?? result.stderr);
				} else {
					console.log(`PASS ${fixture} (${label})`);
				}
			}
		}
	} finally {
		rmSync(temporary, { recursive: true, force: true });
	}
	console.log(
		`${compilations} compilations, ${failures} failures, ${skipped} skipped fixtures.`,
	);
	if (failures > 0) throw new Error("C++ fixture compilation failed.");
}

if (import.meta.main) {
	const { values } = parseArgs({
		options: {
			compiler: { type: "string", default: process.env.CXX ?? "clang++" },
			fixtures: { type: "string" },
		},
	});
	const fixtures: unknown = values.fixtures
		? JSON.parse(values.fixtures)
		: listCppFixtures(root);
	if (
		!Array.isArray(fixtures) ||
		fixtures.some((name) => typeof name !== "string")
	) {
		throw new Error("--fixtures must be a JSON array of fixture names.");
	}
	await checkCppFixtures(values.compiler, fixtures);
}
