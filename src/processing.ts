import path from "node:path";
import { bundle } from "./bundle";
import type {
	LanguageSupport,
	SourceContext,
	TransformOptions,
	TransformResult,
} from "./languages/types";

export type ProcessOptions = SourceContext &
	TransformOptions & {
		language: LanguageSupport;
		executable: string;
		args: readonly string[];
	};

/** Bundle first, then delegate syntax transformations to the selected language. */
export async function processSource(
	source: string,
	options: ProcessOptions,
): Promise<TransformResult> {
	const { language, executable, resourceDirectory, minify, shortenLocals } =
		options;
	const result = await bundle(source, {
		executable,
		args: [...options.args, ...language.bundleArgs(options)],
		inputFileName: language.inputFileName,
		cwd: options.workspaceDirectory ?? path.dirname(options.sourcePath),
	});
	// Failed bundler output may be incomplete; only successful stdout is source.
	if (result.code !== 0) {
		throw new Error(
			result.stderr || `${executable} exited with ${result.code}`,
		);
	}

	return language.transform(result.stdout, {
		resourceDirectory,
		minify,
		shortenLocals,
	});
}
