constexpr int target() { return 2; }
constexpr int f() {
  int target = 1;
  { constexpr int target(); return target(); }
}
static_assert(f() == 2);
