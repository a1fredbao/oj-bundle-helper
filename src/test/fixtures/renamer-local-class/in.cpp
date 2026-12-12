int f() {
  static int longValue = 1;
  int extraValue = 2;
  struct Box { int get() { return longValue; } };
  return Box{}.get() + extraValue;
}
constexpr int constantLocal() {
  constexpr int longValue = 4;
  struct Box { constexpr int get() { return longValue; } };
  return Box{}.get();
}
static_assert(constantLocal() == 4);
