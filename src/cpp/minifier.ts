import type { Node } from "web-tree-sitter";
import { getCppParser } from "./parser";

type SyntaxToken = {
	closesTemplate: boolean;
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

function hasUnbalancedParentheses(replacement: string): boolean {
	let depth = 0;
	let offset = 0;
	while (offset < replacement.length) {
		const rest = replacement.slice(offset);
		if (rest.startsWith("//")) {
			break;
		}
		if (rest.startsWith("/*")) {
			const end = replacement.indexOf("*/", offset + 2);
			if (end === -1) return true;
			offset = end + 2;
			continue;
		}
		const raw = /^(?:u8|u|U|L)?R"([^ ()\\\t\r\n\v\f]{0,16})\(/.exec(rest);
		if (raw) {
			const terminator = `)${raw[1]}"`;
			const end = replacement.indexOf(terminator, offset + raw[0].length);
			if (end === -1) return true;
			offset = end + terminator.length;
			continue;
		}
		const literal = /^(?:u8|u|U|L)?["']/.exec(rest);
		if (literal) {
			const quote = literal[0].at(-1);
			offset += literal[0].length;
			while (offset < replacement.length && replacement[offset] !== quote) {
				offset += replacement[offset] === "\\" ? 2 : 1;
			}
			if (offset >= replacement.length) return true;
			offset++;
			continue;
		}
		// Consume names and numeric digit separators before looking for literals.
		const word =
			/^(?:\.?[0-9][\w$.'\u0080-\uffff]*|[A-Za-z_$\\\u0080-\uffff][\w$\\\u0080-\uffff]*)/.exec(
				rest,
			);
		if (word) {
			offset += word[0].length;
			continue;
		}
		if (replacement[offset] === "(") depth++;
		if (replacement[offset] === ")" && --depth < 0) return true;
		offset++;
	}
	return depth !== 0;
}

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
			closesTemplate: false,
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
				closesTemplate:
					node.type === ">" &&
					(node.parent?.type === "template_argument_list" ||
						node.parent?.type === "template_parameter_list"),
				end: node.endIndex,
				preserveWhitespace,
				start: node.startIndex,
				text: node.text,
				type: "token",
			});
		}
		return;
	}

	let declarator = node.parent?.childForFieldName("declarator");
	while (declarator?.type === "qualified_identifier") {
		declarator = declarator.childForFieldName("name");
	}
	const previous = tokens.at(-1);
	const punctuationOperator =
		declarator?.type === "operator_name" &&
		/^[^A-Za-z0-9_$\\\u0080-\uffff]+$/.test(previous?.text ?? "");
	// Template calls and punctuation operator declarators cannot invoke a macro.
	// Other calls may use a header macro or a returned macro: MAKE()(arguments).
	const macroArguments =
		(node.type === "argument_list" || node.type === "parameter_list") &&
		!previous?.closesTemplate &&
		!punctuationOperator;
	for (const child of node.children) {
		// Stringification drops argument-edge whitespace. Preserve every interior
		// gap, including commas in a variadic pack and nested calls' edge gaps.
		collectSyntaxTokens(
			child,
			tokens,
			preserveWhitespace ||
				(macroArguments && child.type !== "(" && child.type !== ")"),
		);
	}
}

function preserveKnownMacroArguments(
	tokens: SyntaxToken[],
	macroNames: ReadonlySet<string>,
): void {
	if (macroNames.size === 0) return;
	let depth = 0;
	let argumentDepth: number | undefined;
	for (let index = 0; index < tokens.length; index++) {
		const token = tokens[index];
		if (!token || token.type === "preprocessor") continue;
		if (token.text === ")") {
			depth--;
			if (depth === argumentDepth) argumentDepth = undefined;
		}
		if (argumentDepth !== undefined) token.preserveWhitespace = true;
		if (token.text === "(") {
			// A compiler may accept a macro whose name the grammar treats as a
			// keyword (for example sizeof), or an object-like alias to that macro.
			// Its parentheses need not appear in an AST argument_list.
			if (
				argumentDepth === undefined &&
				macroNames.has(tokens[index - 1]?.text ?? "")
			) {
				argumentDepth = depth;
			}
			depth++;
		}
	}
}

function mergesPunctuator(previous: string, next: string): boolean {
	for (const punctuator of PUNCTUATORS) {
		// Maximal munch starts at the whole previous token, never at a suffix
		// inside an already complete operator such as ++ in x++ + y.
		if (
			punctuator.length > previous.length &&
			punctuator.startsWith(previous) &&
			next.startsWith(punctuator.slice(previous.length))
		) {
			return true;
		}
	}
	return false;
}

// Removing a gap must not form a different preprocessing token, such as ++,
// a literal suffix, a comment opener, or the invalid pp-number in 0xFE+1.
function needsSeparator(previous: SyntaxToken, next: SyntaxToken): boolean {
	const previousEnd = previous.text.at(-1) ?? "";
	const nextStart = next.text.at(0) ?? "";
	// Tree-sitter can include a unary sign in its number_literal leaf even
	// though the sign and the pp-number are separate preprocessing tokens.
	const previousIsNumber = /^[+-]?\.?[0-9]/.test(previous.text);
	const joinsIdentifiers =
		/[A-Za-z0-9_$\u0080-\uffff]/.test(previousEnd) &&
		/^(?:[A-Za-z0-9_$\u0080-\uffff]|\\u|\\U)/.test(next.text);
	const joinsLiteralPrefix =
		(nextStart === '"' && /^(?:u8?|U|L)?R?$/.test(previous.text)) ||
		(nextStart === "'" &&
			(/^(?:u8?|U|L)$/.test(previous.text) || previousIsNumber));
	const endsWithLiteral = /["']$/.test(previous.text);
	const nextStartsIdentifier = /^(?:[A-Za-z_$\u0080-\uffff]|\\u|\\U)/.test(
		next.text,
	);
	const needsSpace =
		joinsIdentifiers ||
		joinsLiteralPrefix ||
		(endsWithLiteral && nextStartsIdentifier) ||
		(previousIsNumber &&
			/[eEpP]$/.test(previous.text) &&
			/^[+-]/.test(next.text)) ||
		mergesPunctuator(previous.text, next.text) ||
		(previousEnd === "/" && (nextStart === "/" || nextStart === "*")) ||
		(previousEnd === "." && /[0-9]/.test(nextStart)) ||
		(previousIsNumber && nextStart === ".");

	return needsSpace;
}

export async function minifyCpp(
	source: string,
	resourceDirectory?: string,
): Promise<string> {
	// Trigraph replacement and splicing precede tokenization. Tree-sitter does
	// neither reliably and also predates C++23 braced/named UCNs.
	if (/\?\?[=/'()!<>-]|\\[ \t\v\f]*(?:\r\n?|\n)|\\[uN]\{/.test(source)) {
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
		// The grammar can parse module control lines as ordinary declarations or
		// expressions. Their preprocessing recognition depends on line boundaries.
		if (
			tree.rootNode.children.some((node) =>
				/^(?:export\s+)?(?:module|import)\b/.test(node.text),
			)
		) {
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
						(node.type === "preproc_arg" &&
							(/##|%:%:/.test(node.text) ||
								// A replacement can rearrange which source tokens belong to a
								// stringified argument, beyond the unexpanded syntax tree.
								((node.parent?.type === "preproc_def" ||
									node.parent?.type === "preproc_function_def") &&
									hasUnbalancedParentheses(node.text)))),
				)
		) {
			return source;
		}
		collectSyntaxTokens(tree.rootNode, tokens);
		preserveKnownMacroArguments(
			tokens,
			new Set(
				tree.rootNode
					.descendantsOfType(["preproc_def", "preproc_function_def"])
					.flatMap((node) => {
						const name = node.childForFieldName("name");
						return name ? [name.text] : [];
					}),
			),
		);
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
