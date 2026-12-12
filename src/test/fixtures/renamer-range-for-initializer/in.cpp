constexpr int value[] = {7};
constexpr int f() {
  int sum = 0;
  for (int value : value) { sum += value; }
  return sum;
}
static_assert(f() == 7);
