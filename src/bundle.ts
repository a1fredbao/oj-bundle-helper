import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "cross-spawn";

export type BundleOptions = {
	executable: string;
	args: readonly string[];
	/** A basename supplied by the language adapter, not a source path. */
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
		// Spawn errors reject; exit failures are returned for the caller to interpret.
		child.once("error", reject);
		// Wait for stdio to close as well as process exit so output is complete.
		child.once("close", (code) => {
			resolve({ code, stderr, stdout });
		});
	});
}

/** Run the bundler against a temporary copy, including unsaved editor changes. */
export async function bundle(
	source: string,
	options: BundleOptions,
): Promise<Run> {
	// Snapshot caller-owned options before the first asynchronous operation.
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
		// This function owns the temporary input on every success or failure path.
		await rm(tempDirectory, { recursive: true, force: true });
	}
}
