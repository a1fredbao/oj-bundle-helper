#define GET_VALUE val\
ue
constexpr int splicedMacroReference() {
  int value = 7;
  int answer = 1;
  return GET_VALUE + answer;
}
static_assert(splicedMacroReference() == 8);
