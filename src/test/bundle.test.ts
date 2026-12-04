import { afterAll, beforeAll, describe, expect, mock, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

let activeFile: string;
let workspaceDirectory: string | undefined;
let directory: string;
let executable: string;

mock.module("vscode", () => ({
	window: {
		get activeTextEditor() {
			return { document: { uri: { fsPath: activeFile } } };
		},
	},
	workspace: {
		getWorkspaceFolder: () =>
			workspaceDirectory ? { uri: { fsPath: workspaceDirectory } } : undefined,
		getConfiguration: () => ({
			get: (key: string, fallback: string) => {
				if (key === "executable") return process.execPath;
				if (key === "args") return JSON.stringify(executable);
				return fallback;
			},
		}),
	},
}));

const { bundle } = await import("../bundle");

beforeAll(async () => {
	directory = await realpath(
		await mkdtemp(path.join(os.tmpdir(), "oj-bundle-test-")),
	);
	executable = path.join(directory, "probe.ts");
	await mkdir(path.join(directory, "src"));
	await mkdir(path.join(directory, "other"));
	await writeFile(path.join(directory, "src", "helper.hpp"), "int helper;");
	await writeFile(
		executable,
		`import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
const args = process.argv.slice(2);
const includes = args.flatMap((arg, index) => arg === "-I" ? [args[index + 1]] : []);
const source = readFileSync(args.at(-1), "utf8");
const header = source.match(/#include "([^"]+)"/)[1];
const resolved = includes.map((directory) => path.join(directory, header)).find(existsSync);
console.log(JSON.stringify({ includes, cwd: process.cwd(), resolved }));
`,
	);
});

afterAll(async () => {
	await rm(directory, { recursive: true, force: true });
});

describe("bundle", () => {
	test("keeps sibling headers in the search path alongside the workspace root", async () => {
		activeFile = path.join(directory, "src", "main.cpp");
		workspaceDirectory = directory;

		const result = await bundle('#include "helper.hpp"');

		expect(result.code).toBe(0);
		expect(JSON.parse(result.stdout)).toEqual({
			includes: [path.join(directory, "src"), directory],
			cwd: directory,
			resolved: path.join(directory, "src", "helper.hpp"),
		});
	});

	test("captures the source directory before the active editor changes", async () => {
		activeFile = path.join(directory, "src", "main.cpp");
		workspaceDirectory = undefined;

		const pending = bundle('#include "helper.hpp"');
		activeFile = path.join(directory, "other", "main.cpp");
		const result = await pending;

		expect(result.code).toBe(0);
		expect(JSON.parse(result.stdout)).toEqual({
			includes: [path.join(directory, "src")],
			cwd: path.join(directory, "src"),
			resolved: path.join(directory, "src", "helper.hpp"),
		});
	});
});
