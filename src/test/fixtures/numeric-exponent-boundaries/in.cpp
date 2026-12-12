constexpr unsigned long long operator""_p(unsigned long long value) { return value; }
constexpr unsigned long long operator""_P(unsigned long long value) { return value; }
int f0() { return (0xe + 1) - (0xe - 1); }
int f1() { return (0xFE + 1) - (0xFE - 1); }
int f2() { return (0x0E + 1) - (0x0E - 1); }
int f3() { return (0xBE + 1) - (0xBE - 1); }
int f4() { return (1_p + 1) - (1_p - 1); }
int f5() { return (1_P + 1) - (1_P - 1); }
auto value = 1e+2 + 0x1p-2;
