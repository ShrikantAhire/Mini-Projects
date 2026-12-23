#!/bin/bash
# render_all.sh framesdir [w h spp]  4 workers, small chunks, finished frames are skipped (needs WORK=dir with flood.npz, press.npz)
cd "$(dirname "$0")"; O=$1; mkdir -p "$O"; export O R="${2:-540} ${3:-960} ${4:-6}"
python3 -c "
from film import SHOTS
for s,(a,b) in SHOTS.items():
    n=round(b*24)-round(a*24)
    for i in range(0,n,28): print(s,f'{i}:{min(n,i+28)}')" | grep : | xargs -P4 -L1 bash -c 'python3 film.py $0 $O $1 $R > $O/log_$0_${1%:*}.txt 2>&1 || echo FAIL $0 $1'
ls $O/*_????.png | wc -l
