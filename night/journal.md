# Night loop, 31 Dec 2026, 3 am to 10 am Riyadh (07:00 UTC)

Asked for by the user. Their words, in short: research and think critically about goal and story, look and feel, water mechanics and
smooth gameplay; keep iterating, retest; in the morning a short list of what will improve the game and a rollout plan to a game they can
show friends and family in 1 to 2 weeks. Be critical and challenging, try unconventional things.

Agreed rules: experiments only, on this branch and on a separate private test page. The real game (branch claude/stoic-fermat-g90o5z,
artifact 19a52806-...) is not touched. About eight rounds, each one question, one test, one verdict. Stop early if nothing useful comes.
Things the user has said: likes skipping, speed, leaping, climbing; disliked the quiet pool (hard to reach, launch choppy, not satisfying);
disliked camera takeovers and tilts; no tuning panels; look/style decision is paused (pictures only). MacBook Pro: "decent, not 100%".
Friends and family will see it first, no fixed date.

Test page: https://claude.ai/artifact/GseMVT7bVszywSiJ3KkNq1 (slug 808b49c6-2227-479a-82a7-6f1c4462efac, private)

## Rounds
1. What does a stranger meet in the first minute? (audit)
2. The Run: timed from sea to hilltop, against a ghost
3. The Water Cycle: raindrop on the peak, river, sea, wave, mist, rain
4. The Chase: keep up with dolphins
5. Smoothness: what costs time, what stutters, what can be saved without looking worse
6. The first 60 seconds
7. Look: comparison pictures only
8. Second pass on the best idea, with the hardest criticism I can give it

## Write-up at 09:35: at most five improvements ranked; versions to play (15 min); what was rejected; two-week plan with cuts.

## Verdicts

### Round 1, the first minute: BAD, and nobody had looked
- The start is the plainest spot in the world: a brown mound, a hole, loose stones. No sea, no waterfall in full view.
- Holding forward and nothing else for 9 s ends in near-black forest against a cliff. A guest who does the obvious thing sees the worst of it.
- The first text on screen is one paragraph of about 90 words naming 10 actions (jump, dive, boost, skip, climb, wave, geyser, gather, throw, look).
  The ones the user keeps praising are four: go, jump, dive, boost. The rest is a cut candidate for guests.
- Shade under trees is close to black. That is a look problem AND a gameplay one.
- Web research (3 searches) gave only forum opinions, nothing solid on these questions. Own tests are worth more; no more general searching.
- THE find of round 1: the river above the fall (x -15, z -236, looking south). From there the sea and the towers are framed between two cliffs, the
  current carries you, and holding forward takes you over a 34 m waterfall in about 4 s. Nothing in the game ever starts there.
  The world has one natural line: high river -> fall -> terraces -> lagoon -> open sea, about 450 m. All three ideas should use it.

### Round 2, The Run: WORKS, but only downhill
- First tried sea to hilltop. A robot took 63 s and spent 45 of them stuck at 3 to 10 m/s on the terraces and under the fall. Rejected: it is the
  quiet pool's mistake again (hard climb to reach the fun).
- Turned round: river, fall, terraces, lagoon, sea stacks. 14 rings, 36 s, 18 to 30 m/s nearly all the way. A missed ring costs 2 s, never a way back.
  Ghost of your best run is saved and shown. Restart is instant (T).
- Doubt: it is a race, and a race needs a player who cares about the clock. Good second reason to come back, thin as the first impression.

### Round 3, The Water Cycle: STRONGEST so far
- Rain, river, fall, sea, mist, rain. One lap 43 to 50 s: 27 s fast, 16 to 22 s slow. Four laps are one day: dawn, noon, sunset, night, then an ending.
- It explains itself without a story text, uses the world's one natural line, and starts at the best view in the game.
- Fixed tonight: robot circled the column of light and never got in (8 m wide, now 13 m and it draws you in); mist flight faced away from home; mist was
  too thick and too slow; lights in the sky so the slow part has something to do.
- Doubts: four laps of the same river may be one or two too many. The mist part is pretty but is the least played part.

### Round 4, The Chase: CHARMING, weakest as a goal
- Five dolphins, low hops at speed, leap together with you. First pod was invisible under water; now they travel at the surface.
- A robot filled the bond in 22 s, so it was made slower to fill. They are hard to see from behind at the distance you follow.
- Best use: not a mode. Let the pod join you for the sea part of the Cycle.

### Round 5, smoothness: FOUR REAL CAUSES FOUND, all fixed here, none in the real game yet
- 18 pieces of drawing code were made ready in the middle of play, the first time you reach the terraces, lagoon and sea. Each can stop the picture for a
  moment. This fits the user's "things load as they get closer" and "choppy". Now all done behind the loading screen: 18 -> 0 on the same ride.
- The light pattern on the bed cost 720,000 triangles a frame, 8 of its 9 copies thrown away. One wider sheet: same picture (largest difference 1 step in
  255), 23 to 34 % fewer triangles in every frame (terraces 1.77 -> 1.18 M, sea 2.33 -> 1.73 M, river top 2.66 -> 2.06 M).
- Every change of sharpness rebuilds the big picture buffers, a hitch of its own. Now it settles while the menu is up, and remembers for next time.
- On 120-a-second screens (many MacBook Pros) a machine that just misses flips between 120 and 60, which looks choppy. Now it holds an even 60.
- NOT proven: how much of this the user will feel. No graphics card here, so counts and simulated timings only. Loading is longer by the warm-up
  (9 s on this machine without a graphics card, should be a second or two on a Mac; to be watched).
- The game's own sums are cheap: 3 ms a frame in the middle, 7 to 9 at worst. Nothing to gain there.

### Round 6, the first 60 seconds: THE BIGGEST GAIN OF THE NIGHT
Clumsy test players instead of a skilled robot, in the Cycle:
- Only holds forward, never steers: whole circle in 54 s (fall, terraces, sea, mist, home). The same guest in today's game is in black forest at 9 s.
- Steers a third of a second late, never boosts: 67 s, and collects MORE lights (64) than the skilled fast robot.
- Touches nothing at all: the current carries them over the waterfall in 36 s, then they rest in the pool below.
So: no wrong way to start. This is the answer to "the first minute is bad".
- The 90-word paragraph is gone in the trials. One key at a time, where it helps, gone once done, at most twice: rush at the top, leap at the lights that
  hang high, dive at sea.
- Weakness "four laps of the same river" worked on: dawn alone; noon with five dolphins who wait at the gap in the bar; sunset in rain with the river in
  flood; night with blue lights. A day is 2:50 fast, 4:30 gently.

### Round 7, the look (pictures only): MORE LIGHT IN THE SHADE
- night/shade.jpg: today, a bit more soft light, a lot more. The forest stops being a black hole, sunny parts do not change. The strongest of the three is
  still the most natural to my eye. A tiny change, no cost in speed. User decides.

### Round 8, the hardest criticism of the Cycle
- "It has no ending, only a line of text." True. Now, the last time up, all the lights you gathered climb with you as stars and the sun rises over the
  valley on the way home. Best picture of the night.
- "It pays nothing for leaps and skips, which the user likes most." Half fixed: in the air you draw lights from more than twice as far. A robot that jumps
  blindly gathers about the same as one that does not (43 against 41 at the bay), so this is NOT enough yet. To do: lights placed on the rhythm of the skip.
- "The big moment will stutter, like the quiet pool's." It would have: with the sun moving, a frame cost DOUBLE (1838 against 898), because sky and
  valley shadows were redrawn at full speed in every frame. They now take turns: 14 % extra instead of 104 %. The mist itself costs under 2 %. The same fault is in
  the real game whenever time is set running.
- "Nothing is at stake." True, left alone: guests should not be able to fail.
- "The mist part is thin." Partly true. 16 s, lights to lean for. Watch the user's reaction before adding anything.
- Not testable here: real graphics card, controller, vibration, sound by ear, and whether it is FUN. Only the user can say that.

### Round 9 (extra), make the skip pay: WORKS
- A skip now throws lights ahead of you along your own flight, so it fits any speed. Same stretch of sea, 10 s: swimming 0, sloppy skipping 26,
  well-timed skipping 50. A stored-up leap throws a crown of twelve. One tip teaches it, in the air, the moment it is useful.
- First try paid sloppy and good timing almost the same. Fixed: good timing pays about double.

### Checks on a real page (screenshots)
- Phone: tip lay on top of the buttons, and seven buttons were shown where three are used. Both fixed in the trials (Jump, Dive, Boost only).
- Falling as a drop of light towards the river with the sea ahead is the best opening picture the game has had.

## If there is time left (hourly wake-ups)
1. Read any comments the user left. 2. Only small checks; no new big ideas after 05:00 UTC. 3. Write-up at 06:35 UTC from night/morning.md, then turn the hourly task off.

### 01:05 UTC, last full play-through after all changes
Cycle to its end (129 lights, clean finish), Run (33.5 s), Chase (43 s): all end properly. Rounds are done, stopped early as agreed. Hourly task turned off;
the write-up at 06:35 UTC stays, from night/morning.md.
