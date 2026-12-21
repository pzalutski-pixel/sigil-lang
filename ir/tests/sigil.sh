#!/usr/bin/env bash
# Run from the checkout root after building Sigil and its C runtime on Linux.
set -euo pipefail
sc=./compiler/target/release/sigil-compiler
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/units"
leaf="$work/units/vipromt-kernel.beh"
node ir/src/cli.mjs emit '1:xd*yd*+' sigil > "$leaf"
test "$("$sc" --hash "$leaf")" = "$(awk '/^HASH / {print $2}' "$leaf")"
"$sc" --lib "$work/units" -o "$work/leaf.a"
cat > "$work/check.c" <<'C'
#include <stdint.h>
#include <stdio.h>
extern void sigil_vipromt_kernel(int32_t*,int32_t*,int32_t*);
int main(void) {
    int32_t cases[][3]={{3,4,25},{-7,2,53},{0,0,0},{65536,1,1},{INT32_MAX,INT32_MIN,1}};
    for(unsigned i=0;i<sizeof cases/sizeof *cases;i++) {
        int32_t out=-42;
        sigil_vipromt_kernel(&cases[i][0],&cases[i][1],&out);
        if(out!=cases[i][2]) return 1;
    }
    puts("ViPromt + Sigil LLVM PASS 5");
    return 0;
}
C
cc "$work/check.c" "$work/leaf.a" lib/release/sigil_runtime.lib -pthread -lm -ldl -o "$work/check"
"$work/check"
