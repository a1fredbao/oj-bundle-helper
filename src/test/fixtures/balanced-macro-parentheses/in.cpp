#define OPEN_TEXT "("
#define OPEN_CHAR '('
#define CLOSE_CHAR ')'
#define RAW_TEXT R"tag())tag"
#define NUMBER 1'000
#define FORMULA(value) ((value) + NUMBER) /* ) is inside a comment */
const char * text = OPEN_TEXT;
const char * raw = RAW_TEXT;
int main() {
    return text[0] == OPEN_CHAR && raw[0] == CLOSE_CHAR && FORMULA( 2 ) == 1002 ? 0 : 1;
}
