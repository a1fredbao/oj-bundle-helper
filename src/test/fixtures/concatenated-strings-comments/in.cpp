const char * text = "a" /* remove block comment */ "b" // remove line comment
 "c";
constexpr const char * operator""_suffix(const char * value, decltype(sizeof(0))) { return value; }
constexpr auto suffixed = "a" /* remove UDL block comment */ "b"_suffix;
static_assert(suffixed[0] == 'a' && suffixed[1] == 'b');
const char8_t * utf8 = u8R"tag(a // b)tag" /* remove raw-prefix comment */ u8"c";
const char * raw = R"tag(a /* literal */ b)tag" /* remove concat comment */ "c";
