#!/usr/bin/env bash
# Mix project-1 stems and normalise to -14 LUFS (true peak -1.5 dBTP), two-pass loudnorm.
# Usage: build/mix.sh <stems dir> <out wav>
set -euo pipefail
S=$1; OUT=$2
GRAPH="[0:a]volume=7dB,asplit=2[vo][key];
[2:a]volume=-11dB[mus];
[mus][key]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=350[duck];
[1:a]volume=-3dB[sfx];
[vo][sfx][duck]amix=inputs=3:normalize=0,aformat=channel_layouts=stereo"
PASS1=$(ffmpeg -hide_banner -nostats -i "$S/vo.wav" -i "$S/sfx.wav" -i "$S/music.wav" \
  -filter_complex "$GRAPH,loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json" -f null - 2>&1 | sed -n '/^{/,/^}/p')
get() { echo "$PASS1" | python3 -c "import json,sys; print(json.load(sys.stdin)['$1'])"; }
ffmpeg -hide_banner -v error -y -i "$S/vo.wav" -i "$S/sfx.wav" -i "$S/music.wav" \
  -filter_complex "$GRAPH,loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true,aresample=48000" \
  -t 30 "$OUT"
