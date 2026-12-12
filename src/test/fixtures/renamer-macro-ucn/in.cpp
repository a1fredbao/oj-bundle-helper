#define GET_VALUE \u03bb
constexpr int universalMacroReference() {
  int λ = 7;
  return GET_VALUE;
}
static_assert(universalMacroReference() == 7);
