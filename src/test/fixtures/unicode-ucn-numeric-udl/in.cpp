struct Value { int field; };
constexpr Value operator""_λ(unsigned long long) { return {3}; }
static_assert(1_\u03bb .field == 3);
int main() { return 1_\u03bb .field; }
