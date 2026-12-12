/** A replacement in the original source's UTF-16 offsets, with an exclusive end. */
export type TextEdit = {
	start: number;
	end: number;
	text: string;
};

/**
 * Apply valid, non-overlapping edits without mutating the supplied list.
 * Callers must resolve overlaps and keep offsets within the original source.
 * Insertions at the same offset appear in reverse input order.
 */
export function applyTextEdits(
	source: string,
	edits: readonly TextEdit[],
): string {
	// Work backwards so replacement lengths never shift the remaining offsets.
	// Collect pieces and join once instead of copying the whole string per edit.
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
