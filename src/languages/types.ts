export type RenameRecord = {
	from: string;
	/** Number of edited occurrences, including the declaration. */
	occurrences: number;
	to: string;
};

export type TransformOptions = {
	/** Packaged resource root; each language defines the layout within it. */
	resourceDirectory?: string;
	/** Request whitespace/comment minification independently of local-name shortening. */
	minify?: boolean;
	/** Request local-name shortening when the language implementation supports it. */
	shortenLocals?: boolean;
};

export type TransformResult = {
	code: string;
	renames: RenameRecord[];
	/** Nonfatal transformation failures that the caller should surface with the output. */
	warnings: string[];
};

/** Original document location, retained even when bundling a temporary copy. */
export type SourceContext = {
	sourcePath: string;
	workspaceDirectory?: string;
};

/** Language-specific policy consumed by the shared bundling workflow. */
export type LanguageSupport = {
	/** VS Code language ID used by the registry. */
	id: string;
	/** Basename for the temporary source file, including the language's extension. */
	inputFileName: string;
	/** Extra CLI arguments appended after the user's arguments, before the input path. */
	bundleArgs(context: SourceContext): readonly string[];
	/** Transform successful bundler output without depending on editor state. */
	transform(
		source: string,
		options?: TransformOptions,
	): Promise<TransformResult>;
};
