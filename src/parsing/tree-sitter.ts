import { readFileSync } from "node:fs";
import { Language, type Node, Parser, Query, type Tree } from "web-tree-sitter";

/** The caller owns tree.delete(); root and its descendants require a live tree. */
export type ParsedSource = {
	root: Node;
	tree: Tree;
};

export type TreeSitterResources = {
	runtimePath: string;
	grammarPath: string;
	queryPaths: readonly string[];
};

// Cache initialization promises so concurrent requests share the same load.
const parsers = new Map<string, Promise<Parser>>();
const languages = new Map<string, Promise<Language>>();
const queries = new Map<string, Promise<Query>>();
let runtimeInitialization: Promise<void> | undefined;

function languageKey(resources: TreeSitterResources): string {
	return JSON.stringify([resources.runtimePath, resources.grammarPath]);
}

async function loadLanguage(resources: TreeSitterResources): Promise<Language> {
	// Parser.init controls a single process-wide WASM runtime, even when callers
	// request different grammar or runtime paths. Share the in-flight load.
	runtimeInitialization ??= Parser.init({
		locateFile: (scriptName) =>
			scriptName.endsWith(".wasm") ? resources.runtimePath : scriptName,
	}).catch((error) => {
		// A bad resource path must not prevent a later valid configuration loading.
		runtimeInitialization = undefined;
		throw error;
	});
	await runtimeInitialization;
	return Language.load(resources.grammarPath);
}

function getLanguage(resources: TreeSitterResources): Promise<Language> {
	const key = languageKey(resources);
	let language = languages.get(key);
	if (!language) {
		language = loadLanguage(resources);
		languages.set(key, language);
	}
	return language;
}

export function getParser(resources: TreeSitterResources): Promise<Parser> {
	const key = languageKey(resources);
	let parser = parsers.get(key);
	if (!parser) {
		parser = getLanguage(resources).then((language) => {
			const instance = new Parser();
			instance.setLanguage(language);
			return instance;
		});
		parsers.set(key, parser);
	}
	return parser;
}

export function getQuery(resources: TreeSitterResources): Promise<Query> {
	// Query identity includes the grammar and the ordered set of query files.
	const key = JSON.stringify([languageKey(resources), resources.queryPaths]);
	let query = queries.get(key);
	if (!query) {
		query = getLanguage(resources).then((language) => {
			const source = resources.queryPaths
				.map((file) => readFileSync(file, "utf8"))
				.join("\n");
			return new Query(language, source);
		});
		queries.set(key, query);
	}
	return query;
}

export async function parseSource(
	source: string,
	resources: TreeSitterResources,
): Promise<ParsedSource> {
	const parser = await getParser(resources);
	// Parsers are reused: keep reset and the synchronous parse together, with no
	// await between them that could let another request change parser state.
	parser.reset();
	const tree = parser.parse(source);
	if (!tree) {
		throw new Error("Tree-sitter did not return a syntax tree.");
	}
	return { root: tree.rootNode, tree };
}
