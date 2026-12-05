import type { Node } from "web-tree-sitter";
import { getCppParser } from "./parser";

type SyntaxToken = {
	end: number;
	start: number;
	text: string;
	type: "preprocessor" | "token";
};

// Preserve literal contents and suffixes instead of compacting their children.
const ATOMIC_NODES = new Set([
	"char_literal",
	"concatenated_string",
	"raw_string_literal",
	"string_literal",
	"user_defined_literal",
]);
const PUNCTUATORS = [
	"%:%:",
	">>=",
	"<<=",
	"<=>",
	"->*",
	"...",
	"##",
	"::",
	"->",
	"++",
	"--",
	"<<",
	">>",
	"<=",
	">=",
	"==",
	"!=",
	"&&",
	"||",
	"+=",
	"-=",
	"*=",
	"/=",
	"%=",
	"&=",
	"|=",
	"^=",
	".*",
	"<:",
	":>",
	"<%",
	"%>",
	"%:",
];

function collectSyntaxTokens(node: Node, tokens: SyntaxToken[]): void {
	if (node.type === "comment") {
		return;
	}

	if (node.type.startsWith("preproc_")) {
		// Directives and conditional blocks depend on line boundaries. Keep the
		// entire subtree verbatim, including any comments nested inside it.
		tokens.push({
			end: node.endIndex,
			start: node.startIndex,
			text: node.text,
			type: "preprocessor",
		});
		return;
	}

	if (node.childCount === 0 || ATOMIC_NODES.has(node.type)) {
		if (node.text.length > 0) {
			tokens.push({
				end: node.endIndex,
				start: node.startIndex,
				text: node.text,
				type: "token",
			});
		}
		return;
	}

	for (const child of node.children) {
		collectSyntaxTokens(child, tokens);
	}
}

function mergesPunctuator(previous: string, next: string): boolean {
	for (const punctuator of PUNCTUATORS) {
		for (let split = 1; split < punctuator.length; split++) {
			if (
				previous.endsWith(punctuator.slice(0, split)) &&
				next.startsWith(punctuator.slice(split))
			) {
				return true;
			}
		}
	}
	return false;
}

// Removing a gap must not form a different preprocessing token, such as ++,
// a literal suffix, a comment opener, or the invalid pp-number in 0xFE+1.
function needsSeparator(previous: SyntaxToken, next: SyntaxToken): boolean {
	const previousEnd = previous.text.at(-1) ?? "";
	const nextStart = next.text.at(0) ?? "";
	const joinsIdentifiers =
		/[A-Za-z0-9_$\u0080-\uffff]/.test(previousEnd) &&
		/[A-Za-z0-9_$\u0080-\uffff]/.test(nextStart);
	const joinsLiteralPrefix =
		/[\w$\u0080-\uffff]$/.test(previous.text) &&
		(nextStart === '"' || nextStart === "'");
	const endsWithLiteral = /["']$/.test(previous.text);
	const nextStartsIdentifier = /^[A-Za-z_$]/.test(next.text);
	const needsSpace =
		joinsIdentifiers ||
		joinsLiteralPrefix ||
		(endsWithLiteral && nextStartsIdentifier) ||
		(/^\.?[0-9]/.test(previous.text) &&
			/[eEpP]$/.test(previous.text) &&
			/^[+-]/.test(next.text)) ||
		mergesPunctuator(previous.text, next.text) ||
		(previousEnd === "/" && (nextStart === "/" || nextStart === "*")) ||
		(previousEnd === "." && /[0-9]/.test(nextStart)) ||
		(/[0-9]/.test(previousEnd) && nextStart === ".");

	return needsSpace;
}

export async function minifyCpp(
	source: string,
	resourceDirectory?: string,
): Promise<string> {
	const parser = await getCppParser(resourceDirectory);
	parser.reset();
	const tree = parser.parse(source);
	if (!tree) {
		return source;
	}

	const tokens: SyntaxToken[] = [];
	collectSyntaxTokens(tree.rootNode, tokens);
	// Token text and offsets are snapshots; emission no longer needs the tree.
	tree.delete();

	let result = "";
	let previous: SyntaxToken | undefined;

	const appendNewline = () => {
		if (result.length > 0 && !result.endsWith("\n")) {
			result += "\n";
		}
	};

	for (const token of tokens) {
		if (token.type === "preprocessor") {
			appendNewline();
			result += token.text;
			appendNewline();
			previous = undefined;
			continue;
		}

		// Only preserve necessary gaps that existed in the source. Adjacent AST
		// leaves can already belong to a single operator and must stay adjacent.
		const separated = previous !== undefined && token.start > previous.end;
		if (previous && separated && needsSeparator(previous, token)) {
			result += " ";
		}
		result += token.text;
		previous = token;
	}

	return result.endsWith("\n") ? result.slice(0, -1) : result;
}
