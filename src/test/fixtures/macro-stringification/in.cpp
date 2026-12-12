#define STRINGIFY(x) #x
#define ALIAS STRINGIFY
#define APPLY(M, x) M(x)
#define MAKE() STRINGIFY
const char*direct=STRINGIFY(a + b);
const char*alias=ALIAS(a + b);
const char*forwarded=APPLY(STRINGIFY, a + b);
const char*nested=MAKE()(a + b);
const char*comments=STRINGIFY(a/**/+/**/b);
const char*multiline=STRINGIFY(a
+ b);
