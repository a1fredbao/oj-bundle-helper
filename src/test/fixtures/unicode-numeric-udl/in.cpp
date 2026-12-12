struct Value { int field; };
constexpr Value operator""_λ(unsigned long long) { return {3}; }
constexpr Value operator""_λ(long double) { return {4}; }
static_assert(1_λ .field == 3);
static_assert(1_\u03bb .field == 3);
static_assert(1.0_λ .field == 4);
static_assert(.5_λ .field == 4);
int main() { return 1_λ .field; }
