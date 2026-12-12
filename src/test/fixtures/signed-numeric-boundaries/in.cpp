constexpr auto negative = -0xE + 1;
constexpr auto positive = +0xE - 1;
constexpr auto comment = -0xe/**/+1;
constexpr long double operator""_E(long double value) { return value; }
constexpr auto suffixed = -1.0_E + 1;
struct Value { int field; };
constexpr Value operator""_value(unsigned long long) { return {3}; }
constexpr Value operator""_value(long double) { return {4}; }
constexpr auto member = -1_value .field;
constexpr auto decimal = +.5_value .field;
static_assert(negative == -13 && positive == 13 && comment == -13);
static_assert(suffixed == 0 && member == -3 && decimal == 4);
