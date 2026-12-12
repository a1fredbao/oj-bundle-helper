#define GET_GLOBAL a
#define GET_GLOBAL_FUNCTION() a
constexpr int a = 7;
constexpr int macroReplacement() {
  int value = 1;
  return value + GET_GLOBAL;
}
constexpr int functionMacroReplacement() {
  int value = 1;
  return value + GET_GLOBAL_FUNCTION();
}
static_assert(macroReplacement() == 8);
static_assert(functionMacroReplacement() == 8);
