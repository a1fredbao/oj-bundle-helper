import assert from "node:assert/strict";
import { Parser } from "web-tree-sitter";
import {
	getParser,
	getQuery,
	parseSource,
	type TreeSitterResources,
} from "../../parsing/tree-sitter";

const resources: TreeSitterResources[] = JSON.parse(process.argv[2]);
const initialize = Parser.init.bind(Parser);
let initializations = 0;
Parser.init = (...args) => {
	initializations++;
	return initialize(...args);
};

const parsers = await Promise.all(resources.map(getParser));
assert.equal(initializations, 1);
assert.notEqual(parsers[0], parsers[1]);
for (const configuration of resources) {
	const parsed = await parseSource("int value = 7;", configuration);
	try {
		assert.equal(parsed.root.hasError, false);
		const query = await getQuery(configuration);
		assert.deepEqual(
			query.captures(parsed.root).map((capture) => capture.node.text),
			["value"],
		);
	} finally {
		parsed.tree.delete();
	}
}
