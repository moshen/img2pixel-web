#!/bin/sh
# Build SLK_img2pixel's processing core to WebAssembly with wasi-sdk.
# Usage: WASI_SDK=/path/to/wasi-sdk SRC=/path/to/SoftLK-tools sh build.sh
set -e

WASI_SDK="${WASI_SDK:-/opt/wasi-sdk}"
SRC="${SRC:-../SoftLK-tools}"
HERE="$(cd "$(dirname "$0")" && pwd)"
OUT="${OUT:-$HERE/dist}"
mkdir -p "$OUT"

CC="$WASI_SDK/bin/clang"
CFLAGS="--target=wasm32-wasip1 -O3 -std=c99 -flto -msimd128 -mbulk-memory -mnontrapping-fptoint \
  -I$HERE/stub -I$SRC/SLK_img2pixel -I$SRC/HLH_gui -I$SRC/external -I$SRC/3rd -I$SRC \
  -Wno-unused -Wno-everything"

FILES="$HERE/slk_web.c \
  $SRC/SLK_img2pixel/blur.c $SRC/SLK_img2pixel/dither.c $SRC/SLK_img2pixel/gamma.c \
  $SRC/SLK_img2pixel/hscb.c $SRC/SLK_img2pixel/kmeans.c $SRC/SLK_img2pixel/sample.c \
  $SRC/SLK_img2pixel/sharp.c $SRC/SLK_img2pixel/tint.c \
  $SRC/shared/color.c $SRC/shared/image.c $SRC/shared/rand.c $SRC/shared/pcx.c $SRC/shared/png.c"

$CC $CFLAGS $FILES -o "$OUT/img2pixel.wasm" \
  -mexec-model=reactor \
  -Wl,--gc-sections -Wl,--strip-all \
  -Wl,--initial-memory=33554432 -Wl,--max-memory=4294967296

ls -l "$OUT/img2pixel.wasm"
