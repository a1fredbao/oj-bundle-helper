import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dir, "..");
const output = path.join(root, "resources", "tree-sitter");
// Keep the shared runtime and supported language grammars together for packaging.
const assets = [
	"web-tree-sitter/web-tree-sitter.wasm",
	"tree-sitter-cpp/tree-sitter-cpp.wasm",
];

await mkdir(output, { recursive: true });
await Promise.all(
	assets.map((asset) =>
		copyFile(
			path.join(root, "node_modules", asset),
			path.join(output, path.basename(asset)),
		),
	),
);
