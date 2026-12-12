struct Pair { int left; int right; };
constexpr int value = 7;
constexpr int values[] = {1, 2};
constexpr Pair pairs[] = {{3, 4}};
constexpr int referenceRange() {
  int sum = 0;
  for (const int& value : values) { sum += value; }
  return sum + value;
}
constexpr int structuredRange() {
  int sum = 0;
  for (const auto& [left, right] : pairs) { sum += left + right; }
  return sum + value;
}
constexpr int initializedRange() {
  int sum = 0;
  for (int count = 5; int value : values) { sum += value + count; }
  return sum + value;
}
static_assert(referenceRange() == 10);
static_assert(structuredRange() == 14);
static_assert(initializedRange() == 20);
