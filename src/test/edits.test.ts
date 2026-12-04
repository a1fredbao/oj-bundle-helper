import { describe, expect, test } from "bun:test";
import { applyTextEdits, type TextEdit } from "../text-edits";

describe("applyTextEdits", () => {
	test("applies unsorted edits using original source offsets", () => {
		const source = "int value = 1; return value;";
		const edits: TextEdit[] = [
			{ start: 22, end: 27, text: "a" },
			{ start: 0, end: 0, text: "// generated\n" },
			{ start: 4, end: 9, text: "a" },
			{ start: 12, end: 13, text: "123" },
		];
		const originalEdits = structuredClone(edits);

		expect(applyTextEdits(source, edits)).toBe(
			"// generated\nint a = 123; return a;",
		);
		expect(edits).toEqual(originalEdits);
	});

	test("uses UTF-16 offsets after non-ASCII text", () => {
		const source = "// 中文 🐱\nint value = 1;";
		const start = source.indexOf("value");

		expect(applyTextEdits(source, [{ start, end: start + 5, text: "a" }])).toBe(
			"// 中文 🐱\nint a = 1;",
		);
	});

	test("handles adjacent replacements, deletions, and end insertions", () => {
		expect(
			applyTextEdits("abcdef", [
				{ start: 6, end: 6, text: "!" },
				{ start: 0, end: 2, text: "X" },
				{ start: 2, end: 4, text: "" },
				{ start: 4, end: 6, text: "Y" },
			]),
		).toBe("XY!");
	});

	test("preserves sequential insertion order at the same position", () => {
		expect(
			applyTextEdits("ab", [
				{ start: 1, end: 1, text: "first" },
				{ start: 1, end: 1, text: "second" },
			]),
		).toBe("asecondfirstb");
	});

	test("leaves unedited and empty input unchanged", () => {
		expect(applyTextEdits("int value;", [])).toBe("int value;");
		expect(applyTextEdits("", [])).toBe("");
	});
});
