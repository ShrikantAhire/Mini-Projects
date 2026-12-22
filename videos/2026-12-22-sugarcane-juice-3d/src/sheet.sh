#!/bin/bash
# sheet.sh outdir name w h spp shot:frame ...  (4 at a time, 1 thread each)
O=$1; n=$2; w=$3; h=$4; s=$5; shift 5; mkdir -p $O; cd "$(dirname $0)"
printf "%s\n" "$@" | THREADS=1 FORCE=1 xargs -P4 -I{} bash -c 'x={}; timeout 105 python3 cane.py ${x%:*} '$O' ${x#*:} '"$w $h $s"' 2>&1 | grep -E "^FRAME|Error|line [0-9]"'
a=(); k=0; for x in "$@"; do for f in $(echo ${x#*:}|tr , ' '); do p=$O/${x%:*}_$(printf %04d $f).png; [ -f $p ] && a+=(-i $p) && k=$((k+1)); done; done
ffmpeg -v error -y "${a[@]}" -filter_complex "hstack=inputs=$k" $O/$n.jpg
