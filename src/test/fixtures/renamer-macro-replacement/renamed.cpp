#define GET_GLOBAL a
#define GET_GLOBAL_FUNCTION() a
constexpr int a=7;constexpr int macroReplacement(){int b=1;return b+GET_GLOBAL;}constexpr int functionMacroReplacement(){int b=1;return b+GET_GLOBAL_FUNCTION();}static_assert(macroReplacement()==8);static_assert(functionMacroReplacement()==8);