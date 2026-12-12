int expressions(int x, int y) {
  int sum = x++ + y;
  int difference = x-- - y;
  bool combined = x && &y;
  int prefix = x + ++y;
  int reverse = x - --y;
  return sum + difference + combined + prefix + reverse;
}
