import path from "node:path";
import { transformCpp } from "../cpp";
import type { LanguageSupport } from "./types";

export const cpp: LanguageSupport = {
	id: "cpp",
	inputFileName: "main.cpp",
	bundleArgs({ sourcePath, workspaceDirectory }) {
		// The temporary input loses its original directory, so sibling headers need
		// an explicit search path before the optional workspace-wide include path.
		const directories = new Set([path.dirname(sourcePath)]);
		if (workspaceDirectory) {
			directories.add(workspaceDirectory);
		}
		return [...directories].flatMap((directory) => ["-I", directory]);
	},
	transform: transformCpp,
};
