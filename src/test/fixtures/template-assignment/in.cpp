#include <type_traits>
template <class T>
struct Box {
  template <class U = T, std::enable_if_t<!std::is_integral_v<U>, int> = 0>
  void value() {}
};
