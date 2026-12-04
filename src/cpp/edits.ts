export type TextEdit = {
	start: number;
	end: number;
	text: string;
};

export function applyTextEdits(
	source: string,
	edits: readonly TextEdit[],
): string {
	const sorted = [...edits].sort((left, right) => right.start - left.start);
	const parts: string[] = [];
	let cursor = source.length;

	for (const edit of sorted) {
		parts.push(source.slice(edit.end, cursor), edit.text);
		cursor = edit.start;
	}
	parts.push(source.slice(0, cursor));

	return parts.reverse().join("");
}
