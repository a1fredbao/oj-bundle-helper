#define L
#define u
#define U
#define u8
#define R
#define LR
#define uR
#define UR
#define u8R
const char * text() { return "text"; }
char character() { return 'x'; }
constexpr const char * prefixes[] = {
  L "text", u "text", U "text", u8 "text", R "text",
  LR "text", uR "text", UR "text", u8R "text"
};
int main() {
  if (text()[0] != 't' || character() != 'x') return 1;
  for (const char * value : prefixes) {
    if (value[0] != 't' || value[3] != 't') return 2;
  }
  return 0;
}
