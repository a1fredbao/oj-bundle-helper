#define STRINGIFY(...) #__VA_ARGS__
#define sizeof STRINGIFY
constexpr auto text = sizeof(a + b);
static_assert(text[1] == ' ' && text[3] == ' ');
#undef sizeof
#define sizeof(...) #__VA_ARGS__
constexpr auto direct = sizeof(a + b);
static_assert(direct[1] == ' ' && direct[3] == ' ');
