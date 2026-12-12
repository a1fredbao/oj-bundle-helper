#define value(x) ((x) + 10)
constexpr int f() {
  int value = 1;
  return value(2) + value;
}
static_assert(f() == 13);
