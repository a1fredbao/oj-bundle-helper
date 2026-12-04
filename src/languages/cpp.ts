import path from "node:path";
import { transformCpp } from "../cpp";
import type { LanguageSupport } from "./types";

export const cpp: LanguageSupport = {
	id: "cpp",
	inputFileName: "main.cpp",
	bundleArgs({ sourcePath, workspaceDirectory }) {
		const directories = new Set([path.dirname(sourcePath)]);
		if (workspaceDirectory) {
			directories.add(workspaceDirectory);
		}
		return [...directories].flatMap((directory) => ["-I", directory]);
	},
	transform: transformCpp,
};
