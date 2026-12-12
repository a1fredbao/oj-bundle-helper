constexpr int value = 7;
constexpr int values[] = {1};
constexpr int f() {
  for (int value : values) {}
  return value;
}
static_assert(f() == 7);
