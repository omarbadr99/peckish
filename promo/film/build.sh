#!/bin/bash
set -e
cd "$(dirname "$0")"; mkdir -p gen
objs=""
for f in src/*.isph; do b=$(basename $f); if [ ! -f gen/$b ] || [ $f -nt gen/$b ]; then python3 split.py $f gen/$b; touch src/*.ispc; fi; done
for f in src/*.ispc; do b=$(basename ${f%.ispc}); if [ ! -f gen/$b.o ] || [ $f -nt gen/$b.o ]; then python3 split.py $f gen/$b.ispc; ispc -O3 --opt=fast-math --woff --target=avx512spr-x16 --pic gen/$b.ispc -o gen/$b.o -h gen/${b}_ispc.h; fi; objs="$objs gen/$b.o"; done
g++ -O3 -march=native -fopenmp -fPIC -shared -Igen shim.cpp $objs -o libfilm.so
