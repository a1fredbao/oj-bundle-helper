#define JOIN(left, right) left %:%: right
constexpr int pastedLocal() {
  int value = 7;
  return JOIN(val, ue);
}
static_assert(pastedLocal() == 7);
