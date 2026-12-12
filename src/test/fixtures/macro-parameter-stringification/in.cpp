#define M(...) value = sizeof(#__VA_ARGS__)
#define FN(x) int f(const char *s = #x)
int M(a * b);
FN(int * p) { return sizeof("int * p") == 8 ? s[3] : 0; }
int main() { return value + f(); }
