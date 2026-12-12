constexpr int number = 3;
constexpr int f() {
  auto callback = [number = number + 1]() { return number; };
  return callback();
}
static_assert(f() == 4);
constexpr int first = 3;
constexpr int g() {
  auto callback = [first = 1, second = first + 1]() { return first + second; };
  return callback();
}
static_assert(g() == 5);
