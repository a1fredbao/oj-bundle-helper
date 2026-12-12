# oj-bundle

A VS Code extension for competitive programmers. It invokes
[`oj-bundle`](https://github.com/online-judge-tools/verification-helper), performs
syntax-aware compression, and copies the submission-ready source to the clipboard.

## What It Does

- Bundles the active C++ source with `oj-bundle`.
- Optionally removes comments and redundant whitespace without changing token boundaries.
- Uses Tree-sitter to shorten conservatively resolved local variables and parameters.
- Preserves the source when the syntax tree has errors.

Run `oj-bundle: Bundle and paste` from the command palette, or press
`Ctrl+Alt+S` (`Cmd+Alt+S` on macOS).

## Requirements

Install `verification-helper`:

```bash
uv tool install online-judge-verify-helper
```

or (not quite recommended) via pip:

```bash
pip3 install online-judge-verify-helper
```

## Extension Settings

- `oj-bundle.args`: Additional arguments passed to `oj-bundle`.
- `oj-bundle.executable`: Executable path for `oj-bundle`.
- `oj-bundle.minify`: Remove comments and redundant whitespace. Defaults to `true`.
- `oj-bundle.shortenLocals`: Enable syntax-aware local variable shortening. Defaults
  to `true`.

The two transformation settings are independent. Disable `oj-bundle.minify` to
preserve formatting and comments in the bundled output while still allowing local
name shortening. Disable both settings to copy the bundler's output unchanged:

```json
{
  "oj-bundle.minify": false,
  "oj-bundle.shortenLocals": false
}
```

Minification preserves interior whitespace in potential macro arguments because
stringification can observe it. Argument-edge whitespace, explicit template calls,
and punctuation operator parameters can be compressed. Preprocessor blocks remain
verbatim. Inputs with parse errors, trigraphs, line splices, module control lines,
line-sensitive builtins (such as
`__LINE__` or `std::source_location`), token pasting, macros with unbalanced
parentheses, or C++23 braced/named Unicode escapes are kept as supplied to the
minifier.

C++ fixture compilation runs on pull requests and pushes to main with Clang 18
and GCC 14. Only fixtures affected by the Git diff are compiled; changes to the
minifier, parser, dependencies, or compilation tooling invalidate all fixtures.
Each selected fixture’s input, expected output, and actual minified output are
checked with `-fsyntax-only`. Fixture-local `compile.json` files select the C++
standard or document compiler-specific exclusions. Run `bun run test:cpp` locally,
or `bun run test:cpp --compiler g++` to use GCC.

> [!WARNING]
> According to [AtCoder Rules against Generative AI](https://info.atcoder.jp/entry/llm-rules-en), code obfuscation is prohibited in AtCoder contests.
>
> Therefore, if you are to compete in one of such contests, you should disable `oj-bundle.shortenLocals` in such contests.

## Rename Safety

Only variables and parameters that can be resolved inside a single function are
considered. Names are left unchanged when:

- a function contains a syntax error or another declaration with the same name;
- the symbol is a class member, namespace member, type, function, template parameter,
  or macro;
- the reference is qualified or appears in preprocessor code.

Short names are unique within the function and avoid identifiers already present in
that function.

## Development

Install [Bun](https://bun.sh/) and run:

```bash
bun install
bun run check
bun run build
```

### Version Bumps

The `bump` command creates a `bump/<version>` branch, updates `package.json`,
moves the current `[Unreleased]` CHANGELOG entries into a dated release section,
and commits both files:

```bash
bun run bump patch
bun run bump minor --pre-release
bun run bump major --dry-run
bun run bump patch --no-commit
```

`--dry-run` does not create a branch or modify files. `--no-commit` still creates
the branch and updates both files, but leaves the changes uncommitted. Run
`bun run bump --help` for all options. A clean working tree is required unless
`--force` is passed.

When a prerelease is promoted to the stable version with the same
`major.minor.patch`, notes from matching prerelease sections are carried into the
stable section and the prerelease sections are removed.

Tests do not launch Electron. The final extension is written to `dist/`.
Minifier regression cases live in `src/test/fixtures/<case>/in.cpp` and `out.cpp`.
Each case checks exact output (including internal newlines) and idempotence for
both LF and CRLF input.

### Adding a Language

C++ is currently the only registered language. Language implementations satisfy
the language-neutral contract in `src/languages/types.ts`: a VS Code language ID,
a temporary input filename, bundle arguments, and a source transformation. Add an
implementation under `src/languages/` and register it in `src/languages/index.ts`.

The extension captures the document and configuration, then calls `processSource`.
That shared flow runs the bundler and passes its output to the selected language.
Language implementations own include flags and syntax rules; the process runner
does not depend on VS Code or a particular language.

Languages using Tree-sitter can reuse `src/parsing/tree-sitter.ts` with their own
grammar and query paths. Parser and query caches are isolated by those resources.
Add grammar assets to `scripts/prepare-assets.ts`; the build copies all prepared
assets into `dist/`. Shared text editing lives in `src/text-edits.ts`.
