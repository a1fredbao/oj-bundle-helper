import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import path from "node:path";
import { bundle } from "../bundle";

const probe = [
	'import { readFileSync, realpathSync } from "node:fs";',
	'import path from "node:path";',
	"const file = realpathSync(process.argv.at(-1));",
	'console.log(JSON.stringify({ file, source: readFileSync(file, "utf8"), cwd: process.cwd() }));',
].join("\n");

describe("bundle", () => {
	test("uses the requested filename and cleans up temporary input", async () => {
		const result = await bundle("print(1)", {
			executable: process.execPath,
			args: ["-e", probe],
			inputFileName: "main.py",
		});
		const report = JSON.parse(result.stdout);

		expect(result.code).toBe(0);
		expect(report.source).toBe("print(1)");
		expect(path.basename(report.file)).toBe("main.py");
		expect(report.cwd).toBe(path.dirname(report.file));
		expect(existsSync(report.cwd)).toBe(false);
	});

	test("captures options before asynchronous work without changing caller arguments", async () => {
		const args = ["-e", probe];
		const options = {
			executable: process.execPath,
			args,
			inputFileName: "source.txt",
		};
		const pending = bundle("original source", options);
		options.inputFileName = "other.txt";
		args.push("--changed");
		const result = await pending;
		const report = JSON.parse(result.stdout);

		expect(result.code).toBe(0);
		expect(path.basename(report.file)).toBe("source.txt");
		expect(report.source).toBe("original source");
		expect(args).toEqual(["-e", probe, "--changed"]);
	});

	test("returns stderr and nonzero exit status while removing temporary files", async () => {
		const result = await bundle("source", {
			executable: process.execPath,
			args: [
				"-e",
				`${probe}\nconsole.error("bundle failed"); process.exit(3);`,
			],
			inputFileName: "source.txt",
		});

		expect(result.code).toBe(3);
		expect(result.stderr).toContain("bundle failed");
		expect(existsSync(JSON.parse(result.stdout).file)).toBe(false);
	});
});
