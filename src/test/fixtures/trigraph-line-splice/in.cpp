constexpr int value() { // ??/
    return 1;
    return 0;
}
static_assert(value() == 0, "trigraphs splice before comments are removed");
