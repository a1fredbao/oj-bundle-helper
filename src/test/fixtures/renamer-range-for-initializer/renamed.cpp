constexpr int value[]={7};constexpr int f(){int b=0;for(int a:value){b+=a;}return b;}static_assert(f()==7);
