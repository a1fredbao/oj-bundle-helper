import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
	changedCppFixtures,
	selectCppFixtures,
} from "../../scripts/cpp-fixture-changes";

const directories: string[] = [];
const selectorScript = path.resolve(
	import.meta.dir,
	"../../scripts/cpp-fixture-changes.ts",
);

afterEach(() => {
	for (const directory of directories.splice(0)) {
		rmSync(directory, { recursive: true, force: true });
	}
});

function repository() {
	const cwd = mkdtempSync(path.join(os.tmpdir(), "oj-fixture-changes-"));
	directories.push(cwd);
	const hooksDirectory = path.join(cwd, ".empty-hooks");
	mkdirSync(hooksDirectory);
	// Git for Windows cannot read os.devNull (\\.\nul) as a config file.
	const globalConfig = path.join(cwd, ".empty-gitconfig");
	writeFileSync(globalConfig, "");
	const git = (...args: string[]) =>
		execFileSync(
			"git",
			[
				"-c",
				`core.hooksPath=${hooksDirectory}`,
				"-c",
				"commit.gpgsign=false",
				...args,
			],
			{
				cwd,
				encoding: "utf8",
				stdio: "pipe",
				env: {
					...process.env,
					GIT_CONFIG_NOSYSTEM: "1",
					GIT_CONFIG_GLOBAL: globalConfig,
				},
			},
		).trim();
	const write = (relative: string, source = "int value = 0;\n") => {
		const file = path.join(cwd, relative);
		mkdirSync(path.dirname(file), { recursive: true });
		writeFileSync(file, source);
	};
	const fixture = (name: string) => {
		write(`src/test/fixtures/${name}/in.cpp`);
		write(`src/test/fixtures/${name}/out.cpp`);
	};
	const commit = () => {
		git("add", "-A");
		git("commit", "--quiet", "-m", "fixture selection test");
		return git("rev-parse", "HEAD");
	};
	git("init", "--quiet", "--initial-branch=main");
	git("config", "user.name", "Fixture Tests");
	git("config", "user.email", "fixture-tests@example.invalid");
	fixture("alpha");
	fixture("beta");
	const base = commit();
	return { cwd, git, write, fixture, commit, base };
}

describe("selectCppFixtures", () => {
	test("selects existing fixture names once in a stable order", () => {
		expect(
			selectCppFixtures(
				[
					"src/test/fixtures/beta/compile.json",
					"src/test/fixtures/alpha/in.cpp",
					"src/test/fixtures/beta/out.cpp",
					"src/test/fixtures/deleted/in.cpp",
				],
				["beta", "alpha", "beta", "unchanged"],
			),
		).toEqual(["alpha", "beta"]);
	});

	test.each([
		"src/cpp/index.ts",
		"src/cpp/minifier.ts",
		"src/cpp/parser.ts",
		"src/cpp/renamer.ts",
		"src/text-edits.ts",
		"src/test/minifier.test.ts",
		"src/test/renamer-fixtures.test.ts",
		"src/parsing/tree-sitter.ts",
		"resources/tree-sitter/tree-sitter-cpp.wasm",
		"resources/queries/c.locals.scm",
		"resources/queries/cpp.locals.supplemental.scm",
		"scripts/prepare-assets.ts",
		"scripts/check-cpp-fixtures.ts",
		"scripts/cpp-fixture-changes.ts",
		"package.json",
		"bun.lock",
		"tsconfig.json",
		"bunfig.toml",
		".github/workflows/ci.yaml",
		".github/workflows/cpp-fixtures.yaml",
	])("selects every fixture for shared input %s", (changed) => {
		expect(selectCppFixtures([changed], ["beta", "alpha"])).toEqual([
			"alpha",
			"beta",
		]);
	});

	test("ignores unrelated files and similar path prefixes", () => {
		expect(
			selectCppFixtures(
				[
					"README.md",
					"src/test/cpp-fixture-changes.test.ts",
					"src/parsing-helper.ts",
					"resources/tree-sitter-other/grammar.wasm",
					"resources/queries-other/locals.scm",
					"src/test/fixtures-other/alpha/in.cpp",
					"src/test/fixtures/README.md",
				],
				["alpha"],
			),
		).toEqual([]);
	});
});

describe("changedCppFixtures", () => {
	test("selects a fixture when its expected renamed output changes", () => {
		const repo = repository();
		repo.write("src/test/fixtures/alpha/renamed.cpp", "int a = 0;\n");
		repo.commit();
		expect(changedCppFixtures({ base: repo.base, cwd: repo.cwd })).toEqual([
			"alpha",
		]);
	});

	test("selects newly added fixtures and changes to per-fixture metadata", () => {
		const repo = repository();
		repo.fixture("gamma");
		repo.write("src/test/fixtures/alpha/compile.json", '{"standard":"c++23"}');
		const head = repo.commit();
		expect(
			changedCppFixtures({ base: repo.base, head, cwd: repo.cwd }),
		).toEqual(["alpha", "gamma"]);
	});

	test("ignores deleted fixture directories and includes rename destinations", () => {
		const repo = repository();
		rmSync(path.join(repo.cwd, "src/test/fixtures/alpha"), {
			recursive: true,
		});
		renameSync(
			path.join(repo.cwd, "src/test/fixtures/beta"),
			path.join(repo.cwd, "src/test/fixtures/renamed"),
		);
		repo.commit();
		expect(changedCppFixtures({ base: repo.base, cwd: repo.cwd })).toEqual([
			"renamed",
		]);
	});

	test("runs every current fixture when a shared dependency changes", () => {
		const repo = repository();
		repo.write("src/cpp/minifier.ts", "export {};\n");
		repo.commit();
		expect(changedCppFixtures({ base: repo.base, cwd: repo.cwd })).toEqual([
			"alpha",
			"beta",
		]);
	});

	test("returns no fixtures for unrelated commits", () => {
		const repo = repository();
		repo.write("README.md", "Documentation change.\n");
		repo.commit();
		expect(changedCppFixtures({ base: repo.base, cwd: repo.cwd })).toEqual([]);
	});

	test("preserves special characters in Git paths using NUL-delimited output", () => {
		const repo = repository();
		const name = "space and 中文";
		repo.fixture(name);
		repo.commit();
		expect(changedCppFixtures({ base: repo.base, cwd: repo.cwd })).toEqual([
			name,
		]);
	});

	test("uses the merge base for PRs and endpoint differences for pushes", () => {
		const repo = repository();
		repo.git("switch", "--quiet", "-c", "feature");
		repo.write("src/test/fixtures/alpha/in.cpp", "int feature = 1;\n");
		const head = repo.commit();
		repo.git("switch", "--quiet", "main");
		repo.write("src/test/fixtures/beta/in.cpp", "int target = 1;\n");
		const base = repo.commit();
		repo.git("switch", "--quiet", "feature");
		expect(changedCppFixtures({ base, head, cwd: repo.cwd })).toEqual([
			"alpha",
			"beta",
		]);
		expect(
			changedCppFixtures({ base, head, mergeBase: true, cwd: repo.cwd }),
		).toEqual(["alpha"]);
	});

	test("selects all current fixtures for an all-zero initial-push SHA", () => {
		const repo = repository();
		repo.fixture("new-fixture");
		expect(changedCppFixtures({ base: "0".repeat(40), cwd: repo.cwd })).toEqual(
			["alpha", "beta", "new-fixture"],
		);
	});

	test.each(["in.cpp", "out.cpp"])(
		"fails when a current fixture is missing %s",
		(file) => {
			const repo = repository();
			rmSync(path.join(repo.cwd, "src/test/fixtures/alpha", file));
			repo.commit();
			expect(() =>
				changedCppFixtures({ base: repo.base, cwd: repo.cwd }),
			).toThrow("Incomplete C++ fixture alpha");
		},
	);

	test("fails clearly on unavailable revisions without selecting all fixtures", () => {
		const repo = repository();
		expect(() =>
			changedCppFixtures({ base: "missing-base", cwd: repo.cwd }),
		).toThrow('Unable to resolve Git revision "missing-base"');
		expect(() =>
			changedCppFixtures({
				base: repo.base,
				head: "missing-head",
				cwd: repo.cwd,
			}),
		).toThrow('Unable to resolve Git revision "missing-head"');
	});

	test("prints JSON and appends GitHub output without replacing prior outputs", () => {
		const repo = repository();
		repo.write("src/test/fixtures/alpha/out.cpp", "int changed = 1;\n");
		const head = repo.commit();
		const output = path.join(repo.cwd, "github-output");
		writeFileSync(output, "existing=value\n");
		const result = spawnSync(
			process.execPath,
			[
				selectorScript,
				"--base",
				repo.base,
				"--head",
				head,
				"--merge-base",
				"--github-output",
				output,
			],
			{ cwd: repo.cwd, encoding: "utf8" },
		);
		expect(result.status).toBe(0);
		expect(result.stderr).toBe("");
		expect(JSON.parse(result.stdout)).toEqual(["alpha"]);
		expect(readFileSync(output, "utf8")).toBe(
			'existing=value\nfixtures=["alpha"]\n',
		);
	});

	test.each([
		{ args: [] },
		{ args: ["--unknown"] },
		{ args: ["--base"] },
		{ args: ["unexpected"] },
	])("rejects invalid CLI arguments %j", ({ args }) => {
		const result = spawnSync(process.execPath, [selectorScript, ...args], {
			encoding: "utf8",
		});
		expect(result.status).toBe(1);
		expect(result.stdout).toBe("");
		expect(result.stderr).toContain("[cpp-fixture-changes]");
	});
});
