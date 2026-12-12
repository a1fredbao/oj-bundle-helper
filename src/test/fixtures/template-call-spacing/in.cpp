template <class T>
struct Point {
  T x;
  T y;
  Point(T a, T b) : x(a), y(b) {}
  Point operator+(const Point &other) const {
    return Point<T>( x + other.x, y + other.y );
  }
};
int potential_macro(int value) { return value; }
Point<int> point(int a, int b, int c, int d) {
  return Point<int>( a + b, potential_macro( c + d ) );
}
template <class T> struct Wrapper { T value; };
Wrapper<Wrapper<int> > nested;
