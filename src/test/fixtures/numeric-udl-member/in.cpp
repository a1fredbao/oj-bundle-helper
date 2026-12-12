struct Value { int field; };
constexpr Value operator""_value(unsigned long long) { return {3}; }
constexpr Value operator""_value(long double) { return {4}; }
static_assert(1_value .field == 3);
static_assert(0xFE_value .field == 3);
static_assert(1.0_value .field == 4);
static_assert(.5_value .field == 4);
int main() { return 1_value .field; }
