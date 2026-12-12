import { execFileSync } from "node:child_process";
import { appendFileSync, type Dirent, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

const FIXTURES_DIRECTORY = "src/test/fixtures";
const SHARED_PATHS = new Set([
	"src/cpp/index.ts",
	"src/cpp/minifier.ts",
	"src/cpp/parser.ts",
	"src/cpp/renamer.ts",
	"src/text-edits.ts",
	"src/test/minifier.test.ts",
	"src/test/renamer-fixtures.test.ts",
	"scripts/prepare-assets.ts",
	"scripts/check-cpp-fixtures.ts",
	"scripts/cpp-fixture-changes.ts",
	"package.json",
	"bun.lock",
	"tsconfig.json",
	"bunfig.toml",
	".github/workflows/ci.yaml",
	".github/workflows/cpp-fixtures.yaml",
]);
const SHARED_DIRECTORIES = [
	"src/parsing/",
	"resources/tree-sitter/",
	"resources/queries/",
];

/** Select existing fixtures, including all of them when shared inputs change. */
export function selectCppFixtures(
	changedPaths: readonly string[],
	fixtures: readonly string[],
): string[] {
	const available = [...new Set(fixtures)].sort();
	if (
		changedPaths.some(
			(changed) =>
				SHARED_PATHS.has(changed) ||
				SHARED_DIRECTORIES.some((directory) => changed.startsWith(directory)),
		)
	) {
		return available;
	}

	const selected = new Set<string>();
	for (const changed of changedPaths) {
		if (changed.startsWith(`${FIXTURES_DIRECTORY}/`)) {
			const relative = changed.slice(FIXTURES_DIRECTORY.length + 1);
			const separator = relative.indexOf("/");
			if (separator !== -1) {
				selected.add(relative.slice(0, separator));
			}
		}
	}
	return available.filter((fixture) => selected.has(fixture));
}

export function listCppFixtures(
	cwd = path.resolve(import.meta.dir, ".."),
): string[] {
	const directory = path.join(cwd, FIXTURES_DIRECTORY);
	let entries: Dirent[];
	try {
		entries = readdirSync(directory, { withFileTypes: true });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
		throw error;
	}
	const fixtures = entries.filter((entry) => entry.isDirectory());
	for (const fixture of fixtures) {
		for (const file of ["in.cpp", "out.cpp"]) {
			let isFile = false;
			try {
				isFile = statSync(path.join(directory, fixture.name, file)).isFile();
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
			}
			if (!isFile) {
				throw new Error(
					`Incomplete C++ fixture ${fixture.name}: missing ${file}.`,
				);
			}
		}
	}
	return fixtures.map((fixture) => fixture.name).sort();
}

function resolveCommit(revision: string, cwd: string): string {
	try {
		return execFileSync(
			"git",
			["rev-parse", "--verify", "--end-of-options", `${revision}^{commit}`],
			{ cwd, encoding: "utf8", stdio: "pipe" },
		).trim();
	} catch {
		throw new Error(
			`Unable to resolve Git revision ${JSON.stringify(revision)}.`,
		);
	}
}

/** Compare push endpoints, or a PR's merge base, against its head commit. */
export function changedCppFixtures(options: {
	base: string;
	head?: string;
	mergeBase?: boolean;
	cwd?: string;
}): string[] {
	const cwd = options.cwd ?? path.resolve(import.meta.dir, "..");
	const fixtures = listCppFixtures(cwd);
	// GitHub uses an all-zero before SHA for a newly created branch.
	if (/^0+$/.test(options.base)) return fixtures;
	const base = resolveCommit(options.base, cwd);
	const head = resolveCommit(options.head ?? "HEAD", cwd);
	const range = `${base}${options.mergeBase ? "..." : ".."}${head}`;
	let changed: string;
	try {
		changed = execFileSync(
			"git",
			["diff", "--name-only", "-z", "--no-renames", range, "--"],
			{ cwd, encoding: "utf8", stdio: "pipe" },
		);
	} catch {
		throw new Error(`Unable to compare Git revisions ${range}.`);
	}
	return selectCppFixtures(changed.split("\0").filter(Boolean), fixtures);
}

if (import.meta.main) {
	try {
		const { values } = parseArgs({
			args: process.argv.slice(2),
			options: {
				base: { type: "string" },
				head: { type: "string" },
				"merge-base": { type: "boolean", default: false },
				"github-output": { type: "string" },
			},
			strict: true,
			allowPositionals: false,
		});
		if (!values.base) throw new Error("--base <revision> is required.");
		const fixtures = changedCppFixtures({
			base: values.base,
			head: values.head,
			mergeBase: values["merge-base"],
			cwd: process.cwd(),
		});
		const json = JSON.stringify(fixtures);
		if (values["github-output"]) {
			appendFileSync(values["github-output"], `fixtures=${json}\n`);
		}
		console.log(json);
	} catch (error) {
		console.error(
			`[cpp-fixture-changes] ${error instanceof Error ? error.message : String(error)}`,
		);
		process.exitCode = 1;
	}
}
