B="/c/Program Files/Blender Foundation/Blender 4.5/blender.exe"; W=$(cygpath -w "$PWD"); q=$1; w=$2; shift 2
for n in "$@"; do timeout 500 "$B" -b -P art.py -- $n "$W\\t-$n.png" $q $w > log-$n.txt 2>&1 & done; wait; grep -H "Error\|line " $(for n in "$@"; do echo log-$n.txt; done) | head
