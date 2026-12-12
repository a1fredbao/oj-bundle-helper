import { describe, expect, test } from "bun:test";
import path from "node:path";
import { transformCpp } from "../cpp";

describe("transformCpp", () => {
	test("handles the reported modern template syntax", async () => {
		const source = `
template <class T>
struct Halfplane : Line<T> {
  template <class U = T, std::enable_if_t<!std::is_integral_v<U>, int> = 0>
  Halfplane(T A, T B, T C) {
    T aa = A < T(0) ? -A : A;
  }
};`;
		const result = await transformCpp(source);

		expect(result.warnings).toEqual([]);
		expect(result.code).toContain(
			"std::enable_if_t<!std::is_integral_v<U>,int> =0",
		);
		expect(result.code).not.toContain("int>=0");
	});

	test("shortens safely resolved locals and parameters", async () => {
		const source = `
int solve(int value) {
  int answer = value + 1;
  for (int index = 0; index < answer; index++) {
    answer += index;
  }
  return answer;
}`;
		const result = await transformCpp(source);

		expect(result.code).toBe(
			"int solve(int c){int a=c+1;for(int b=0;b<a;b++){a+=b;}return a;}",
		);
		expect(result.renames.map((rename) => rename.from).sort()).toEqual([
			"answer",
			"index",
			"value",
		]);
	});

	test("leaves a name alone when a function contains shadowing", async () => {
		const source = `
int f() {
  int value = 1;
  {
    int value = 2;
    return value;
  }
}`;
		const result = await transformCpp(source);

		expect(result.code).toContain("int value=1");
		expect(result.code).toContain("int value=2");
	});

	test("does not rename member names", async () => {
		const source = `
struct Box { int value; };
int f(Box box) {
  int answer = box.value;
  return answer;
}`;
		const result = await transformCpp(source);

		expect(result.code).toContain(".value");
		expect(result.code).not.toContain("answer");
	});

	test("updates explicit lambda captures", async () => {
		const source = `
int f() {
  int value = 1;
  auto callback = [value]() { return value + 1; };
  return callback();
}`;
		const result = await transformCpp(source);

		expect(result.code).not.toContain("value");
		expect(result.code).not.toContain("callback");
	});

	test("shortens structured bindings", async () => {
		const source = `
int f(Pair pair) {
  auto [left, right] = pair;
  return left + right;
}`;
		const result = await transformCpp(source);

		expect(result.code).not.toContain("left");
		expect(result.code).not.toContain("right");
	});

	test("renames declarations in condition scopes", async () => {
		const source = `
int f(int value) {
  if (int answer = value) {
    return answer;
  }
  return 0;
}`;
		const result = await transformCpp(source);

		expect(result.code).not.toContain("answer");
	});

	test("does not rename namespace-scope variables", async () => {
		const source = `
int globalValue = 1;
int f() {
  return globalValue;
}`;
		const result = await transformCpp(source);

		expect(result.code).toContain("globalValue");
	});

	test.each([
		["GET_VALUE", "value"],
		["GET_VALUE()", "value"],
		["GET_VALUE()", "变量"],
	])(
		"keeps local names referenced by macro bodies: %s uses %s",
		async (macro, name) => {
			const source = `#define ${macro} ${name}
int f() { int ${name} = 1; int answer = 2; return ${macro} + answer; }`;
			const result = await transformCpp(source);

			expect(result.warnings).toEqual([]);
			expect(result.code).toContain(`int ${name}=1`);
			expect(result.renames.map((rename) => rename.from)).toEqual(["answer"]);
		},
	);

	test.each(["#define a 5", "#define a() 5"])(
		"reserves translation-unit macro names: %s",
		async (macro) => {
			const source = `${macro}\nint f() { int value = 3; return value; }`;
			const result = await transformCpp(source);

			expect(result.warnings).toEqual([]);
			expect(result.code).toContain("int f(){int b=3;return b;}");
		},
	);

	test.each([
		[
			"preprocessor conditions",
			"int count = 0;\n#ifndef LOCAL\ncount++;\n#endif\nreturn count;",
			"count",
		],
		[
			"template arguments",
			"constexpr int number = 3; return f<number>();",
			"number",
		],
		[
			"qualified enumerators",
			"enum class Color { red }; return int(Color::red);",
			"red",
		],
		[
			"qualified decltype expressions",
			"Box value; return decltype(value)::value_type{};",
			"value",
		],
	])("keeps a local with an unsafe use in %s", async (_, body, name) => {
		const result = await transformCpp(`int f() { ${body} }`);

		expect(result.warnings).toEqual([]);
		expect(result.renames.map((rename) => rename.from)).not.toContain(name);
		expect(result.code).toContain(name);
	});

	test("uses independent short-name pools for each function", async () => {
		const source = `
int first(int value) { int answer = value; return answer; }
int second(int value) { int answer = value; return answer; }`;
		const result = await transformCpp(source);

		expect(result.code).toBe(
			"int first(int b){int a=b;return a;}int second(int b){int a=b;return a;}",
		);
	});

	test("uses UTF-16 tree ranges after non-ASCII source text", async () => {
		const source = `
// 中文注释
int f(int value) {
  int answer = value;
  return answer;
}`;
		const result = await transformCpp(source);

		expect(result.code).toBe("int f(int b){int a=b;return a;}");
	});

	test("preserves source when the syntax tree contains errors", async () => {
		const source = `
int f() {
  int value = 1;
  invalid syntax here;
  return value;
}`;
		const result = await transformCpp(source);

		expect(result.warnings).toHaveLength(1);
		expect(result.code).toBe(source);
	});

	test("can disable local name shortening", async () => {
		const source = "int f(int value) { int answer = value; return answer; }";
		const result = await transformCpp(source, { shortenLocals: false });

		expect(result.renames).toEqual([]);
		expect(result.code).toContain("int answer=value");
	});

	test.each([
		[true, true, "int f(int a){return a;}"],
		[true, false, "int f(int value){return value;}"],
		[false, true, "// keep this comment\nint f(int a) {\n  return a;\n}\n"],
		[
			false,
			false,
			"// keep this comment\nint f(int value) {\n  return value;\n}\n",
		],
	])(
		"controls minification (%s) independently from local shortening (%s)",
		async (minify, shortenLocals, expected) => {
			const source =
				"// keep this comment\nint f(int value) {\n  return value;\n}\n";
			const result = await transformCpp(source, { minify, shortenLocals });

			expect(result.code).toBe(expected);
			expect(result.warnings).toEqual([]);
			expect(result.renames.map((rename) => rename.from)).toEqual(
				shortenLocals ? ["value"] : [],
			);
		},
	);

	test.each([true, false])(
		"preserves source when minifier resources are missing (shortening: %s)",
		async (shortenLocals) => {
			const source =
				"// keep the last available source\nint f() { return 1; }\n";
			const result = await transformCpp(source, {
				shortenLocals,
				resourceDirectory: path.join(
					import.meta.dir,
					"missing-tree-sitter-resources",
				),
			});

			expect(result.code).toBe(source);
			expect(result.renames).toEqual([]);
			expect(result.warnings).toHaveLength(shortenLocals ? 2 : 1);
			expect(result.warnings.at(-1)).toStartWith(
				"C++ output was not minified:",
			);
		},
	);

	test("needs no parser resources when both transformations are disabled", async () => {
		const source = "// leave this input untouched\r\nint f( {\r\n";
		const result = await transformCpp(source, {
			minify: false,
			shortenLocals: false,
			resourceDirectory: path.join(
				import.meta.dir,
				"missing-tree-sitter-resources",
			),
		});

		expect(result).toEqual({ code: source, renames: [], warnings: [] });
	});
});
