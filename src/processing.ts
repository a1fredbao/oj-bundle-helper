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

export async function processSource(
	source: string,
	options: ProcessOptions,
): Promise<TransformResult> {
	const { language, executable, resourceDirectory, shortenLocals } = options;
	const result = await bundle(source, {
		executable,
		args: [...options.args, ...language.bundleArgs(options)],
		inputFileName: language.inputFileName,
		cwd: options.workspaceDirectory ?? path.dirname(options.sourcePath),
	});
	if (result.code !== 0) {
		throw new Error(
			result.stderr || `${executable} exited with ${result.code}`,
		);
	}

	return language.transform(result.stdout, {
		resourceDirectory,
		shortenLocals,
	});
}
