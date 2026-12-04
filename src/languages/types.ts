export type RenameRecord = {
	from: string;
	occurrences: number;
	to: string;
};

export type TransformOptions = {
	resourceDirectory?: string;
	shortenLocals?: boolean;
};

export type TransformResult = {
	code: string;
	renames: RenameRecord[];
	warnings: string[];
};

export type SourceContext = {
	sourcePath: string;
	workspaceDirectory?: string;
};

export type LanguageSupport = {
	id: string;
	inputFileName: string;
	bundleArgs(context: SourceContext): readonly string[];
	transform(
		source: string,
		options?: TransformOptions,
	): Promise<TransformResult>;
};
