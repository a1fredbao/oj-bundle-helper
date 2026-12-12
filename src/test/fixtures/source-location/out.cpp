#include <source_location>
int main() {
    auto location = std::source_location::current();
    return location.line() + location.column();
}
