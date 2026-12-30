# bash go.sh <samples> <width> <scene…>   One picture at a time, and only while the card is cool and free: it is shared with other work
B="/c/Program Files/Blender Foundation/Blender 4.5/blender.exe"; W=$(cygpath -w "$PWD"); O=${OUT:-$W}; q=$1; w=$2; shift 2
for n in "$@"; do
  for i in $(seq 25); do s=$(nvidia-smi --query-gpu=utilization.gpu,temperature.gpu --format=csv,noheader,nounits | tr -d ' \r'); [ "${s%,*}" -lt 60 ] && [ "${s#*,}" -lt 76 ] && break; [ $i = 25 ] && { echo "card busy ($s), stopped before $n"; exit 3; }; sleep 4; done
  timeout 300 "$B" -b -P art.py -- $n "$O\\t-$n.png" $q $w > "$O/log-$n.txt" 2>&1; grep -H "Error\|line [0-9]" "$O/log-$n.txt" | head -4; echo "$n done, card $(nvidia-smi --query-gpu=temperature.gpu --format=csv,noheader)°"; done
