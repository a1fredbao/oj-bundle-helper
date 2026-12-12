#define TEXT(value) #value
#define DIGRAPH_TEXT(value) %:value
constexpr int stringifiedLocal() {
  int longValue = 1;
  return sizeof(TEXT(longValue));
}
constexpr int digraphStringifiedLocal() {
  int longValue = 1;
  return sizeof(DIGRAPH_TEXT(longValue));
}
static_assert(stringifiedLocal() == 10);
static_assert(digraphStringifiedLocal() == 10);
