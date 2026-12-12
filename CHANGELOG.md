# Change Log

All notable changes to the "oj-bundle" extension will be documented in this file.

Check [Keep a Changelog](http://keepachangelog.com/) for recommendations on how to structure this file.

## [Unreleased]

## [1.1.0] - 2026-12-12

- Added an independent `oj-bundle.minify` setting to enable or disable comment and whitespace compression.
- Replaced the legacy whitespace scanner with syntax-aware C++ compression.
- Fixed template parameter boundaries such as `int> = 0`.
- Preserved macro stringification whitespace, Unicode token boundaries, numeric literal member access, and line-sensitive preprocessing during minification.
- Removed redundant spacing in explicit template calls, punctuation operator parameters, macro argument edges, and complete operator boundaries.
- Removed comments between concatenated literals and expanded fixture regression coverage with exact newline and idempotence checks.
- Added conservative scope-based local variable shortening.
- Added fallback behavior for syntax errors and unreadable grammar assets.
- Migrated the development workflow from npm/ESLint to Bun/Biome.
- Added cross-platform Bun CI, build verification, and Dependabot configuration.
- Added a Bun release command for version bumps and CHANGELOG updates.
