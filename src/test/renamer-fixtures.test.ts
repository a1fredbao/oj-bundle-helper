import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { transformCpp } from "../cpp";
import { minifyCpp } from "../cpp/minifier";

function normalizeFixture(source: string): string {
	return source.replace(/\r\n/g, "\n").replace(/\n$/, "");
}

describe("local renaming fixtures", () => {
	const fixturesDirectory = join(import.meta.dir, "fixtures");
	const directories = readdirSync(fixturesDirectory, { withFileTypes: true })
		.filter(
			(entry) =>
				entry.isDirectory() &&
				existsSync(join(fixturesDirectory, entry.name, "renamed.cpp")),
		)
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
			).replace(/\r?\n/g, lineEnding);
			const expected = normalizeFixture(
				readFileSync(join(fixturesDirectory, directory, "renamed.cpp"), "utf8"),
			);

			for (const minify of [true, false]) {
				const result = await transformCpp(source, { minify });
				expect(result.warnings).toEqual([]);
				const actual = minify ? result.code : await minifyCpp(result.code);
				expect(normalizeFixture(actual)).toBe(expected);
			}
		});
	}
});
