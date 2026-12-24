# Water valley

A water world to explore in the browser: a river falls from a karst plateau, runs down travertine terraces and meets a lagoon, a sandbar and the open sea. A companion to the desert valley.

Open `index.html` through any web server (for example `python3 -m http.server`). There is no build step; three.js 0.170 loads from a CDN.

## How it works

| File | What it does |
|---|---|
| `src/water.js` | The live water: a shallow-water simulation of the whole 512 m valley, a cell every 50 cm, on the graphics card. Also wind ripples and the light they focus on the bed |
| `src/surface.js` | How water looks: refraction, colour with depth, reflections, foam, the great fall, spray, drifting petals |
| `src/ground.js` | Terrain, sand, travertine and the carved limestone |
| `src/forest.js` | Eleven kinds of plant, from flowering trees to hanging vines, and grass |
| `src/light.js`, `src/post.js` | Sun, moon, sky, clouds, shadows, haze, shafts of light, tone |
| `src/drift.js` | Floating logs, which the water carries and which hold the water back in turn, and the walled-up spring |
| `src/weather.js` | Rain, wet ground, and the flood that follows late |
| `src/main.js` | The frame, walking, wading, swimming, diving, flying, controls |
| `tools/` | Python and C that made the land, rocks, plants and the river's settled state |

Water enters at the river's head, and also at the freed spring, the hillside brooks and as rain when those run. It leaves to the open sea, and a little soaks into dry ground. Everything between follows from the ground.

## Rebuilding the land

    pip install numpy scipy scikit-image fast-simplification pillow
    mkdir -p /tmp/valley
    python3 tools/rocks.py /tmp/valley/kit.pkl
    python3 tools/textures.py
    MIN=9 python3 tools/world.py /tmp/valley

`tools/land.py` holds the shape of the valley. `MIN` is how many minutes of river flow to settle; the result is kept until the ground changes. Delete `kit.pkl` after editing `tools/rocks.py`.

## Next

The character and the bending. The spring's stones and the logs are ready to be moved by it (`loosen` and `logs` in `src/drift.js`). `uPoke` and `uPokeV` in `src/water.js` already push, lift and stir the simulated water, which is how wading and clicking work now.
