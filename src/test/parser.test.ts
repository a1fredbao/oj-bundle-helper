import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { copyFile, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
	getParser,
	getQuery,
	parseSource,
	type TreeSitterResources,
} from "../parsing/tree-sitter";

let directory: string;
let resources: TreeSitterResources;
let otherGrammar: TreeSitterResources;
let numberQueryPath: string;

beforeAll(async () => {
	directory = await mkdtemp(path.join(os.tmpdir(), "oj-parser-test-"));
	const assets = path.resolve(import.meta.dir, "../../resources/tree-sitter");
	const identifierQueryPath = path.join(directory, "identifiers.scm");
	numberQueryPath = path.join(directory, "numbers.scm");
	await writeFile(identifierQueryPath, "(identifier) @identifier");
	await writeFile(numberQueryPath, "(number_literal) @number");
	resources = {
		runtimePath: path.join(assets, "web-tree-sitter.wasm"),
		grammarPath: path.join(assets, "tree-sitter-cpp.wasm"),
		queryPaths: [identifierQueryPath],
	};
	otherGrammar = {
		...resources,
		grammarPath: path.join(directory, "other-grammar.wasm"),
	};
	await copyFile(resources.grammarPath, otherGrammar.grammarPath);
});

afterAll(async () => {
	await rm(directory, { recursive: true, force: true });
});

describe("Tree-sitter resources", () => {
	test("shares runtime initialization across concurrent grammar loads", () => {
		// A fresh process ensures another test has not initialized the runtime.
		const result = spawnSync(
			process.execPath,
			[
				path.join(import.meta.dir, "support/tree-sitter-runtime.ts"),
				JSON.stringify([resources, otherGrammar]),
			],
			{ encoding: "utf8" },
		);
		expect(result.stderr).toBe("");
		expect(result.status).toBe(0);
	});

	test("keeps configured grammars independent", async () => {
		const parser = await getParser(resources);
		const otherParser = await getParser(otherGrammar);
		expect(otherParser).not.toBe(parser);

		for (const config of [resources, otherGrammar]) {
			const parsed = await parseSource("int value = 7;", config);
			try {
				const query = await getQuery(config);
				expect(parsed.root.hasError).toBe(false);
				expect(
					query.captures(parsed.root).map((capture) => capture.node.text),
				).toEqual(["value"]);
			} finally {
				parsed.tree.delete();
			}
		}
	});

	test("does not reuse a query compiled for another query set", async () => {
		const identifiers = await getQuery(resources);
		const numbers = await getQuery({
			...resources,
			queryPaths: [numberQueryPath],
		});
		const parsed = await parseSource("int value = 7;", resources);
		try {
			expect(
				identifiers.captures(parsed.root).map((capture) => capture.node.text),
			).toEqual(["value"]);
			expect(
				numbers.captures(parsed.root).map((capture) => capture.node.text),
			).toEqual(["7"]);
		} finally {
			parsed.tree.delete();
		}
	});
});
