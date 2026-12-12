void foo(int a, int b, int x, int * pointer = nullptr) {
  a *= b;
  int y = a * b;
  int z = x + +y;
  if (pointer) { *pointer = z; }
}
