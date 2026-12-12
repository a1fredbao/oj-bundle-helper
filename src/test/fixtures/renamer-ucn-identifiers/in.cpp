constexpr int unicodeReference() { int λvalue = 1; return \u03bbvalue; }
constexpr int unicodeDeclaration() { int \u03bbvalue = 2; return λvalue; }
constexpr int uppercaseEscape() { int λvalue = 3; return \U000003BBvalue; }
constexpr int ordinary() { int longValue = 4; return longValue; }
static_assert(unicodeReference() == 1);
static_assert(unicodeDeclaration() == 2);
static_assert(uppercaseEscape() == 3);
static_assert(ordinary() == 4);
