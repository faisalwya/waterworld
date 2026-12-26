# Water valley

A water world to explore in the browser: a river falls from a karst plateau, runs down travertine terraces and meets a lagoon, a sandbar and the open sea. A companion to the desert valley.

Open `index.html` through any web server (for example `python3 -m http.server`). There is no build step; three.js 0.170 loads from a CDN.

## How it works

| File | What it does |
|---|---|
| `src/water.js` | The live water: a shallow-water simulation of the whole 512 m valley, a cell every 50 cm, on the graphics card. Also wind ripples and the light they focus on the bed |
| `src/geyser.js` | The column of water a geyser throws up |
| `src/ribbon.js` | How you look: the skin of water drawn along your path, and the light in it |
| `src/crest.js` | The wave you turn into when you surf: its edge, curl and the light inside |
| `src/surface.js` | How water looks: refraction, colour with depth, reflections, foam, the great fall, spray, drifting petals |
| `src/ground.js` | Terrain, sand, travertine and the carved limestone |
| `src/forest.js` | Eleven kinds of plant, from flowering trees to hanging vines, and grass |
| `src/light.js`, `src/post.js` | Sun, moon, sky, clouds, shadows, haze, shafts of light, tone |
| `src/blob.js` | You: a blob of water. How it moves, swims, climbs, gathers and throws, and its stand-in look |
| `src/drift.js` | Floating logs, which the water carries and which hold the water back in turn, and the walled-up spring |
| `src/weather.js` | Rain, wet ground, and the flood that follows late |
| `src/main.js` | The frame, the camera that follows the blob, flying, controls |
| `tools/` | Python and C that made the land, rocks, plants and the river's settled state |

Water enters at the river's head, and also at the freed spring, the hillside brooks and as rain when those run. It leaves to the open sea, and a little soaks into dry ground. Everything between follows from the ground.

## Rebuilding the land

    pip install numpy scipy scikit-image fast-simplification pillow
    mkdir -p /tmp/valley
    python3 tools/rocks.py /tmp/valley/kit.pkl
    python3 tools/textures.py
    MIN=9 python3 tools/world.py /tmp/valley

`tools/land.py` holds the shape of the valley. `MIN` is how many minutes of river flow to settle; the result is kept until the ground changes. Delete `kit.pkl` after editing `tools/rocks.py`.

## Playing

You are one body of water that never changes shape by swapping: a round drop at rest, drawn out along its own path as it speeds up (`src/ribbon.js`). Moving is a trade between weight and speed (`flow` in `src/blob.js`). Hold Space and you are heavy: you plunge and drive yourself faster under the water, or press into a slope on land. Let go and you rise and leave the water as fast as you swam. Going down gives speed, going up takes it, a dive held on the way in is clean and gains a little, and a flat fall slaps and loses some. The foot of a step or a cliff turns you up it, the lip turns you forward again (`tip`), and falling water helps you climb.

You hold water and weigh what you hold: small is quick and jumps high, large is slow and shoves boulders. What you gather leaves the pool, and what you throw lands in the same simulation (`give` in `src/water.js`), so nothing is lost. `near` in the same file reads back the water around the blob every frame. In open sea, hold Z or X for the big wave; it breaks on the shore and you run on over the sand; A and D, or looking aside, bend its path, W builds the wave, S lets it down and slows it, and the view follows behind on a spring, further back from a big one. `wave` in `src/blob.js` steers and `uWave` in `src/water.js` drives the water under you at just the speed that carries a hill of it along, so the wave gathers itself from the water it meets and none is made. That hill is what you ride; `src/crest.js` draws the tall curling wave over it, with you as the light inside. `b.size` is how big you made it, 1 a big wave and 2 a giant, shown by the bar on screen. The wave that stands is never bigger than there is room for (`room`). You see it from behind; it stands square across your path, its outer shoulder rises in a turn, and past the middle of the bar it curls over forward. When you let go it breaks and throws you clear (`loose`). Over water it feeds you a little; over dry land it is made of what you hold. Water running down a wall can be ridden straight up. Press R for a geyser (`gush` and `burst` in `src/blob.js`, drawn by `src/geyser.js`): hold it to build one, or press it in the air to slam down and be thrown higher the further you fell. In a pool the water comes out of the pool, on dry land out of you, and all of it falls back into the simulation. The feel is set by the numbers at the top of `src/blob.js` and in its `flow` function. The meadow beside the terraces is a place to try things out; `tools/land.py` shapes it.

## Next

Judge how it plays, then more powers (freezing water, parting it), then the character's real look.
