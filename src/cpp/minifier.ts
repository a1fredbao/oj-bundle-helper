import type { Node } from "web-tree-sitter";
import { getCppParser } from "./parser";

type SyntaxToken = {
	end: number;
	preserveWhitespace: boolean;
	start: number;
	text: string;
	type: "preprocessor" | "token";
};

// Preserve literal contents. Suffixes keep their original adjacency, while
// concatenated literals can lose comments.
const ATOMIC_NODES = new Set([
	"char_literal",
	"raw_string_literal",
	"string_literal",
]);
const LINE_SENSITIVE_IDENTIFIERS =
	/\b(?:__LINE__|__builtin_LINE|__builtin_COLUMN|__builtin_source_location|source_location)\b/;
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

function collectSyntaxTokens(
	node: Node,
	tokens: SyntaxToken[],
	preserveWhitespace = false,
): void {
	if (node.type === "comment") {
		return;
	}

	if (node.type.startsWith("preproc_")) {
		// Directives and conditional blocks depend on line boundaries. Keep the
		// entire subtree verbatim, including any comments nested inside it.
		tokens.push({
			end: node.endIndex,
			preserveWhitespace: false,
			start: node.startIndex,
			text: node.text,
			type: "preprocessor",
		});
		return;
	}

	const atomicUserLiteral =
		node.type === "user_defined_literal" &&
		!node.children.some((child) => child.type === "concatenated_string");
	if (
		node.childCount === 0 ||
		ATOMIC_NODES.has(node.type) ||
		atomicUserLiteral
	) {
		if (node.text.length > 0) {
			tokens.push({
				end: node.endIndex,
				preserveWhitespace,
				start: node.startIndex,
				text: node.text,
				type: "token",
			});
		}
		return;
	}

	for (const child of node.children) {
		// Calls and apparent function declarators can be macros supplied by a header
		// or another macro. Stringification observes every gap in their arguments.
		collectSyntaxTokens(
			child,
			tokens,
			preserveWhitespace ||
				node.type === "argument_list" ||
				node.type === "parameter_list",
		);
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
		/^(?:[A-Za-z0-9_$\u0080-\uffff]|\\u|\\U)/.test(next.text);
	const joinsLiteralPrefix =
		/[\w$\u0080-\uffff]$/.test(previous.text) &&
		(nextStart === '"' || nextStart === "'");
	const endsWithLiteral = /["']$/.test(previous.text);
	const nextStartsIdentifier = /^(?:[A-Za-z_$\u0080-\uffff]|\\u|\\U)/.test(
		next.text,
	);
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
		(/^\.?[0-9]/.test(previous.text) && nextStart === ".");

	return needsSpace;
}

export async function minifyCpp(
	source: string,
	resourceDirectory?: string,
): Promise<string> {
	// Splicing precedes tokenization, but Tree-sitter can split an identifier
	// across the splice. The grammar also predates C++23 braced/named UCNs.
	if (/\\[ \t\v\f]*(?:\r\n?|\n)|\\[uN]\{/.test(source)) {
		return source;
	}

	const parser = await getCppParser(resourceDirectory);
	parser.reset();
	const tree = parser.parse(source);
	if (!tree) {
		return source;
	}
	const tokens: SyntaxToken[] = [];
	try {
		// An incomplete tree can omit or misclassify preprocessing tokens even for
		// valid C++ (for example, digraph directives or Unicode literal suffixes).
		if (tree.rootNode.hasError) {
			return source;
		}
		if (
			tree.rootNode
				.descendantsOfType([
					"identifier",
					"type_identifier",
					"field_identifier",
					"namespace_identifier",
					"preproc_arg",
				])
				.some(
					(node) =>
						LINE_SENSITIVE_IDENTIFIERS.test(node.text) ||
						// Token pasting can synthesize __LINE__ or a location builtin.
						(node.type === "preproc_arg" && /##|%:%:/.test(node.text)),
				)
		) {
			return source;
		}
		collectSyntaxTokens(tree.rootNode, tokens);
	} finally {
		// Token text and offsets are snapshots; emission no longer needs the tree.
		tree.delete();
	}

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
		if (
			previous &&
			separated &&
			((previous.preserveWhitespace && token.preserveWhitespace) ||
				needsSeparator(previous, token))
		) {
			result += " ";
		}
		result += token.text;
		previous = token;
	}

	return result.endsWith("\n") ? result.slice(0, -1) : result;
}
