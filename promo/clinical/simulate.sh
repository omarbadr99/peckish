#!/bin/bash
# Make the drop and the ink. Parts that are already there are kept.
set -e
cd "$(dirname "$0")/drop"
if [ ! -f drop.bin ]; then g++ -O3 -march=native -ffast-math -fno-finite-math-only -fopenmp -o drop drop.cpp; python3 start.py .05 drop .012 135 .9999 .14; ./drop drop.set drop.phi0 drop.bin; fi
cd ../ink
ispc -O3 --opt=fast-math --woff --target=avx512spr-x16 --pic ink.ispc -o ink.o -h ink_ispc.h; g++ -O3 -march=native -fopenmp -fPIC -shared inkrun.cpp ink.o -o libink.so
mkdir -p deep days
[ -f deep/0341 ] || python3 deep.py x --res 800 --hw .18 --top .08 --grav .30 --push .12 --lat -.30 --band .24 --seed 5 --nu 4e-5 --T 5.7 --pack deep
seq 0 20 | OMP_NUM_THREADS=1 xargs -P "$(nproc)" -I{} sh -c '[ -f days/{}.npy ] || python3 dish.py {} days/{}.npy --n 256 --seed $(( {} + 3 ))'
[ -f meal.npy ] || python3 dish.py one meal.npy --n 448 --hw .62 --settle .5 --T 2.4 --kick 1.0 --grav 2.4 --nu 1.6e-5 --thick .021 --seed 2
