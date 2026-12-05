import { existsSync } from "node:fs";
import path from "node:path";
import type { Parser, Query } from "web-tree-sitter";
import {
	getParser,
	getQuery,
	type ParsedSource,
	parseSource,
	type TreeSitterResources,
} from "../parsing/tree-sitter";

function findAssetDirectory(): string {
	const candidates = [
		process.env.OJ_BUNDLE_TREE_SITTER_DIR,
		__dirname,
		path.resolve(__dirname, "..", "..", "resources", "tree-sitter"),
		path.resolve(process.cwd(), "resources", "tree-sitter"),
	].filter((candidate): candidate is string => Boolean(candidate));

	const directory = candidates.find((candidate) =>
		existsSync(path.join(candidate, "tree-sitter-cpp.wasm")),
	);
	if (!directory) {
		throw new Error(
			`Unable to locate Tree-sitter assets in: ${candidates.join(", ")}`,
		);
	}
	return directory;
}

function findQueryDirectory(): string {
	const candidates = [
		__dirname,
		path.resolve(__dirname, "..", "..", "resources", "queries"),
		path.resolve(process.cwd(), "resources", "queries"),
	];
	const directory = candidates.find((candidate) =>
		existsSync(path.join(candidate, "cpp.locals.scm")),
	);
	if (!directory) {
		throw new Error("Unable to locate the C++ locals query.");
	}
	return directory;
}

function resolveResources(resourceDirectory?: string): TreeSitterResources {
	// The packaged layout has WASM files at its root and queries under queries/.
	// Development callers can omit the root and use the repository fallbacks.
	const assetDirectory = resourceDirectory ?? findAssetDirectory();
	const queryDirectory = resourceDirectory
		? path.join(resourceDirectory, "queries")
		: findQueryDirectory();
	return {
		runtimePath: path.join(assetDirectory, "web-tree-sitter.wasm"),
		grammarPath: path.join(assetDirectory, "tree-sitter-cpp.wasm"),
		// C++ inherits the C captures; supplemental rules cover extra declarations.
		queryPaths: [
			"c.locals.scm",
			"cpp.locals.scm",
			"cpp.locals.supplemental.scm",
		].map((file) => path.join(queryDirectory, file)),
	};
}

export function getCppParser(resourceDirectory?: string): Promise<Parser> {
	return getParser(resolveResources(resourceDirectory));
}

export function getCppQuery(resourceDirectory?: string): Promise<Query> {
	return getQuery(resolveResources(resourceDirectory));
}

export function parseCpp(
	source: string,
	resourceDirectory?: string,
): Promise<ParsedSource> {
	return parseSource(source, resolveResources(resourceDirectory));
}
