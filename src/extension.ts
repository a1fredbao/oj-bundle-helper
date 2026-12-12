import path from "node:path";
import stringArgv from "string-argv";
import * as vscode from "vscode";
import { getLanguage } from "./languages";
import { processSource } from "./processing";

function errorMessage(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

async function bundleAndPaste(extensionPath: string): Promise<void> {
	const editor = vscode.window.activeTextEditor;
	if (!editor) {
		return;
	}

	try {
		const document = editor.document;
		const language = getLanguage(document.languageId);
		if (!language) {
			throw new Error(`Unsupported language: ${document.languageId}`);
		}
		const config = vscode.workspace.getConfiguration("oj-bundle", document.uri);
		// Read the source and its context before yielding: the active editor can
		// change while the external bundler is running.
		const transformed = await processSource(document.getText(), {
			language,
			sourcePath: document.uri.fsPath,
			workspaceDirectory: vscode.workspace.getWorkspaceFolder(document.uri)?.uri
				.fsPath,
			executable: config.get("executable", "oj-bundle"),
			args: stringArgv(config.get("args", "")),
			resourceDirectory: path.join(extensionPath, "dist"),
			minify: config.get("minify", true),
			shortenLocals: config.get("shortenLocals", true),
		});
		await vscode.env.clipboard.writeText(transformed.code);

		if (transformed.warnings.length > 0) {
			await vscode.window.showWarningMessage(
				`Bundle copied, but ${transformed.warnings.join(" ")}`,
			);
		} else {
			await vscode.window.showInformationMessage("Bundle copied to clipboard.");
		}
	} catch (error) {
		await vscode.window.showErrorMessage(
			`Failed to bundle the code: ${errorMessage(error)}`,
		);
	}
}

export function activate(context: vscode.ExtensionContext): void {
	context.subscriptions.push(
		vscode.commands.registerCommand("oj-bundle.bundle-and-paste", () =>
			bundleAndPaste(context.extensionPath),
		),
	);
}

export function deactivate(): void {}
