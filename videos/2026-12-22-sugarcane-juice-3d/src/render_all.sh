#!/bin/bash
# render_all.sh framesdir [w h spp]   resumable: finished frames are skipped
cd "$(dirname $0)"; O=$1; mkdir -p $O; export O R="${2:-540} ${3:-960} ${4:-8}" THREADS=1
xargs -P4 -L1 bash -c 'python3 cane.py $0 $O $1 $R > $O/log_$0_${1%:*}.txt 2>&1 || echo FAIL $0 $1' < jobs.txt
ls $O/*_????.png | wc -l
