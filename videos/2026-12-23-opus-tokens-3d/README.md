# Compress your Opus 5.6 tokens: 3D reel (9:16, 28 s)

Modelled and rendered in code with Blender Cycles. Voice: Edge TTS Brian. No paid services.

| Time | Shot | Point |
|---|---|---|
| 0:00 | Cubes flood a clapperboard | 18,701,682 tokens for one 30-second reel |
| 0:04 | White cubes in the pile (4 of 800, to scale) | Claude wrote 0.5%, 96% was cache re-reads |
| 0:09 | Shockwave | `/clear` for a new task, files stay |
| 0:13 | Press | `/compact` for the same task |
| 0:19 | Dial | `/effort` lower for simple jobs |
| 0:21 | 1 cube against 5 | Input $4, output $20 per million tokens |
| 0:25 | Save card | The three commands |

## Where the numbers come from
Token counts: usage log of the sugarcane reel session (22 to 23 Dec 2026), Opus 5.6 only:
cache reads 17,886,261 + cache writes 704,488 + new input 16,755 + output 94,178.
Commands: https://code.claude.com/docs/en/costs
Prices: https://platform.claude.com/docs/en/about-claude/pricing

## Rebuild (Python 3.13)
    pip install bpy==5.3.1 edge-tts scipy pillow
    cd src; export WORK=/tmp/w; mkdir -p $WORK; cp vo.txt $WORK; (cd $WORK && python3 <path>/src/tts.py)
    python3 sim.py flood $WORK/flood.npz & python3 sim.py press $WORK/press.npz & wait
    ./render_all.sh $WORK/f          # resumable, 4 workers
    python3 audio.py $WORK/mix.wav
    python3 compose.py $WORK/f $WORK/mix.wav out.mp4

## Why it renders faster than the sugarcane reel
No glass or liquid, 2 light bounces, OpenImageDenoise in FAST mode (17 s to 9 s per frame in a one-frame test),
physics baked once, backdrop and bloom added in compositing. Text changes only need compose.py.
