import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { minifyCpp } from "../cpp/minifier";

// Only file conventions are ignored; internal newlines are significant in C++.
function normalizeFixture(source: string): string {
	return source.replace(/\r\n/g, "\n").replace(/\n$/, "");
}

describe("minifyCpp fixtures", () => {
	const fixturesDirectory = join(import.meta.dir, "fixtures");
	const directories = readdirSync(fixturesDirectory, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
		.sort();

	for (const directory of directories) {
		test.each([
			["LF", "\n"],
			["CRLF", "\r\n"],
		])(`${directory} (%s)`, async (_, lineEnding) => {
			const source = readFileSync(
				join(fixturesDirectory, directory, "in.cpp"),
				"utf8",
			);
			const expected = readFileSync(
				join(fixturesDirectory, directory, "out.cpp"),
				"utf8",
			);
			const result = await minifyCpp(source.replace(/\r?\n/g, lineEnding));

			expect(normalizeFixture(result)).toBe(normalizeFixture(expected));
			expect(await minifyCpp(result)).toBe(result);
		});
	}
});
