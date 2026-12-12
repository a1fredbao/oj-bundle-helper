import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { getLanguage } from "../languages";
import { cpp } from "../languages/cpp";
import type { LanguageSupport } from "../languages/types";
import { processSource } from "../processing";

let directory: string;
let executable: string;
const inspectingCpp: LanguageSupport = {
	...cpp,
	async transform(code) {
		return { code, renames: [], warnings: [] };
	},
};

beforeAll(async () => {
	directory = await realpath(
		await mkdtemp(path.join(os.tmpdir(), "oj-processing-test-")),
	);
	executable = path.join(directory, "probe.ts");
	await mkdir(path.join(directory, "src"));
	await writeFile(path.join(directory, "src", "helper.hpp"), "int helper;");
	await writeFile(
		executable,
		[
			'import { existsSync, readFileSync } from "node:fs";',
			'import path from "node:path";',
			"const args = process.argv.slice(2);",
			"const file = args.at(-1);",
			'const source = readFileSync(file, "utf8");',
			'if (args.includes("--echo")) { process.stdout.write(source); } else {',
			'const includes = args.flatMap((arg, index) => arg === "-I" ? [args[index + 1]] : []);',
			'const header = source.match(/#include "([^"]+)"/)?.[1];',
			"const resolved = header && includes.map((directory) => path.join(directory, header)).find(existsSync);",
			"console.log(JSON.stringify({ includes, cwd: process.cwd(), resolved, fileName: path.basename(file), args, source }));",
			"}",
		].join("\n"),
	);
});

afterAll(async () => {
	await rm(directory, { recursive: true, force: true });
});

describe("processSource", () => {
	test("keeps sibling headers alongside the workspace root", async () => {
		const result = await processSource('#include "helper.hpp"', {
			language: inspectingCpp,
			sourcePath: path.join(directory, "src", "main.cpp"),
			workspaceDirectory: directory,
			executable: process.execPath,
			args: [executable],
		});

		expect(JSON.parse(result.code)).toMatchObject({
			includes: [path.join(directory, "src"), directory],
			cwd: directory,
			resolved: path.join(directory, "src", "helper.hpp"),
		});
	});

	test("keeps the original document context after the caller changes it", async () => {
		const options = {
			language: inspectingCpp,
			sourcePath: path.join(directory, "src", "main.cpp"),
			executable: process.execPath,
			args: [executable],
		};
		const pending = processSource('#include "helper.hpp"', options);
		options.sourcePath = path.join(directory, "other.cpp");
		const result = await pending;

		expect(JSON.parse(result.code)).toMatchObject({
			includes: [path.join(directory, "src")],
			cwd: path.join(directory, "src"),
			resolved: path.join(directory, "src", "helper.hpp"),
		});
	});

	test("does not duplicate includes for a source in the workspace root", async () => {
		const result = await processSource("int value;", {
			language: inspectingCpp,
			sourcePath: path.join(directory, "main.cpp"),
			workspaceDirectory: directory,
			executable: process.execPath,
			args: [executable],
		});

		expect(JSON.parse(result.code).includes).toEqual([directory]);
	});

	test.each([true, false])(
		"runs the registered C++ transformation with minification set to %s",
		async (minify) => {
			const language = getLanguage("cpp");
			if (!language) throw new Error("Missing C++ support");
			const result = await processSource("int f(int value) { return value; }", {
				language,
				sourcePath: path.join(directory, "src", "main.cpp"),
				executable: process.execPath,
				args: [executable, "--echo"],
				minify,
				shortenLocals: false,
			});

			expect(result).toEqual({
				code: minify
					? "int f(int value){return value;}"
					: "int f(int value) { return value; }",
				renames: [],
				warnings: [],
			});
			expect(getLanguage("unsupported")).toBeUndefined();
		},
	);

	test.each([true, false])(
		"accepts another language and forwards minification set to %s",
		async (minify) => {
			const language: LanguageSupport = {
				id: "test-language",
				inputFileName: "main.toy",
				bundleArgs: () => ["--toy"],
				async transform(source, options) {
					const report = JSON.parse(source);
					expect(report.fileName).toBe("main.toy");
					expect(report.includes).toEqual([]);
					expect(report.args).toContain("--toy");
					expect(report.source).toBe("toy source");
					expect(options).toEqual({
						resourceDirectory: "custom-resources",
						minify,
						shortenLocals: false,
					});
					return {
						code: "transformed toy",
						renames: [],
						warnings: ["toy warning"],
					};
				},
			};
			const result = await processSource("toy source", {
				language,
				sourcePath: path.join(directory, "main.toy"),
				executable: process.execPath,
				args: [executable],
				resourceDirectory: "custom-resources",
				minify,
				shortenLocals: false,
			});

			expect(result).toEqual({
				code: "transformed toy",
				renames: [],
				warnings: ["toy warning"],
			});
		},
	);

	test("does not transform output when bundling fails", async () => {
		let transformed = false;
		await expect(
			processSource("source", {
				language: {
					...inspectingCpp,
					async transform(code) {
						transformed = true;
						return { code, renames: [], warnings: [] };
					},
				},
				sourcePath: path.join(directory, "main.cpp"),
				executable: process.execPath,
				args: ["-e", 'console.error("missing header"); process.exit(1);', "--"],
			}),
		).rejects.toThrow("missing header");
		expect(transformed).toBe(false);
	});
});
