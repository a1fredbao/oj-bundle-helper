#define STRINGIFY(...) #__VA_ARGS__
#define OPEN 0)+STRINGIFY(
#define DIGIT_OPEN 0*1'000)+STRINGIFY(2'000
#define BEGIN (0
#define END 0)
const char * text = (OPEN<int>( a + b ));
const char * digits = (DIGIT_OPEN<int>( a + b ));
int main() {
    return __builtin_strcmp(text, "<int>( a + b )") + __builtin_strcmp(digits, "2'000<int>( a + b )") + (BEGIN + 2 + END);
}
