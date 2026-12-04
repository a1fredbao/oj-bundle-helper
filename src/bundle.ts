import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import spawn from "cross-spawn";

export type BundleOptions = {
	executable: string;
	args: readonly string[];
	inputFileName: string;
	cwd?: string;
};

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

export async function bundle(
	source: string,
	options: BundleOptions,
): Promise<Run> {
	const { executable, inputFileName, cwd } = options;
	const args = [...options.args];
	const tempDirectory = await mkdtemp(
		path.join(os.tmpdir(), "oj-bundle-helper-"),
	);
	const inputFile = path.join(tempDirectory, inputFileName);

	try {
		await writeFile(inputFile, source, "utf8");

		args.push(inputFile);

		return await runProcess(executable, args, cwd ?? tempDirectory);
	} finally {
		await rm(tempDirectory, { recursive: true, force: true });
	}
}
