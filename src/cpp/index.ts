import type {
	RenameRecord,
	TransformOptions,
	TransformResult,
} from "../languages/types";
import { minifyCpp } from "./minifier";
import { getCppQuery, parseCpp } from "./parser";
import { shortenLocals } from "./renamer";

/**
 * Run independently enabled local renaming and minification, in that order.
 * Each stage reports a warning and keeps the last available source when it fails.
 */
export async function transformCpp(
	source: string,
	options: TransformOptions = {},
): Promise<TransformResult> {
	const renames: RenameRecord[] = [];
	const warnings: string[] = [];
	let transformed = source;

	if (options.shortenLocals ?? true) {
		try {
			const parsed = await parseCpp(source, options.resourceDirectory);
			try {
				// Incomplete trees are unsuitable for resolving definitions and uses.
				if (parsed.root.hasError) {
					warnings.push(
						"Local names were not shortened because the C++ syntax tree contains errors.",
					);
				} else {
					const query = await getCppQuery(options.resourceDirectory);
					const result = shortenLocals(source, parsed.root, query);
					transformed = result.code;
					renames.push(...result.renames);
				}
			} finally {
				parsed.tree.delete();
			}
		} catch (error) {
			warnings.push(
				`Local names were not shortened: ${
					error instanceof Error ? error.message : String(error)
				}`,
			);
		}
	}

	let code = transformed;
	// A skipped rename pass does not prevent whitespace/comment minification.
	if (options.minify ?? true) {
		try {
			code = await minifyCpp(transformed, options.resourceDirectory);
		} catch (error) {
			warnings.push(
				`C++ output was not minified: ${
					error instanceof Error ? error.message : String(error)
				}`,
			);
		}
	}

	return { code, renames, warnings };
}
