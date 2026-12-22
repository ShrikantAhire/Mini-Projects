# How sugarcane juice is made: 3D explainer (9:16, 30 s)

Modelled and rendered in code with Blender Cycles. No AI-generated footage and no paid services in the video.

| Time | Shot | What it teaches |
|---|---|---|
| 0:00 | Cane field | Sugarcane is a giant grass (*Saccharum officinarum*) |
| 0:03 | Cut stem | Vascular bundles and juicy storage tissue |
| 0:07 | Inside the cells | Vacuole holds the sugary water, cellulose wall around it |
| 0:11 | Steel rollers | Cells burst, juice runs out |
| 0:16 | Sieve | Fibre (bagasse) stays, juice passes |
| 0:18 | One drop | Camera dives through the surface |
| 0:20 | Molecules | Water, sucrose, glucose, fructose, potassium, caffeic acid |
| 0:27 | The glass | Ice, lime, "It is still sugar" |

Composition ranges (water 75 to 85%, sucrose 10 to 21%, glucose and fructose 0.3 to 3%):
https://www.researchgate.net/publication/382222823 (read from the abstract, not the full paper).
Molecule shapes are computed 3D structures (RDKit). Molecules are enlarged and their counts are not to scale.

## Rebuild
    pip install bpy==5.3.1 edge-tts scipy pillow          # Python 3.13
    cd src
    mkdir -p /tmp/w && cp vo.txt /tmp/w && (cd /tmp/w && python3 <path>/src/tts.py)
    ./render_all.sh /tmp/w/final                          # about 2 h on 4 CPU cores, resumable
    python3 audio.py /tmp/w /tmp/w/mix.wav
    python3 compose.py /tmp/w/final /tmp/w /tmp/w/mix.wav out.mp4
`tts.py` points at this container's certificate bundle; delete its first line on a normal machine.
Font: Fredoka (OFL, licence in `src/fonts`).
