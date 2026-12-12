#define STRINGIFY(x) #x
#define VARIADIC(...) #__VA_ARGS__
constexpr const char * edges = STRINGIFY( a + b );
constexpr const char * variadic = VARIADIC( a , b, c );
constexpr const char * nested = STRINGIFY( STRINGIFY( a + b ) );
static_assert(edges[1]==' '&&edges[3]==' ');
static_assert(variadic[1]==' '&&variadic[3]==' '&&variadic[6]==' ');
static_assert(nested[10]==' '&&nested[16]==' ');
