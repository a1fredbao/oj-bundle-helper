import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import spawn from "cross-spawn";
import stringArgv from "string-argv";
import { window, workspace } from "vscode";

export type Run = {
	code: number | null;
	stderr: string;
	stdout: string;
};

async function runProcess(
	executable: string,
	args: readonly string[],
	cwd: string,
): Promise<Run> {
	return new Promise((resolve, reject) => {
		const child = spawn(executable, args, { cwd });
		let stdout = "";
		let stderr = "";

		child.stdout?.on("data", (chunk: Buffer) => {
			stdout += chunk.toString();
		});
		child.stderr?.on("data", (chunk: Buffer) => {
			stderr += chunk.toString();
		});
		child.once("error", reject);
		child.once("close", (code) => {
			resolve({ code, stderr, stdout });
		});
	});
}

export async function bundle(source: string): Promise<Run> {
	const uri = window.activeTextEditor?.document.uri;
	const directory = uri ? path.dirname(uri.fsPath) : undefined;
	const workspaceDirectory = uri
		? workspace.getWorkspaceFolder(uri)?.uri.fsPath
		: undefined;
	const tempDirectory = await mkdtemp(
		path.join(os.tmpdir(), "oj-bundle-helper-"),
	);
	const inputFile = path.join(tempDirectory, "main.cpp");

	try {
		await writeFile(inputFile, source, "utf8");

		const config = workspace.getConfiguration("oj-bundle");
		const executable = config.get("executable", "oj-bundle");
		const args = stringArgv(config.get("args", ""));
		if (directory) {
			args.push("-I", directory);
		}
		if (workspaceDirectory && workspaceDirectory !== directory) {
			args.push("-I", workspaceDirectory);
		}
		args.push(inputFile);

		return await runProcess(
			executable,
			args,
			workspaceDirectory ?? directory ?? tempDirectory,
		);
	} finally {
		await rm(tempDirectory, { recursive: true, force: true });
	}
}
