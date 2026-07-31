# Barnyard Brawler — Desktop Edition

A one-on-one 2D arcade fighting game for the browser. Every August the six orneriest families
in Pickaway Holler settle the year's arguments the only civilized way anybody ever agreed on:
a fistfight at the county fairgrounds. Six proud, funny, deeply competent country folk — a
luthier who fights with a banjo, a diesel mechanic who out-engineers you, a hog farmer who
apologizes for every knockdown, a grandmother who is the scariest person in the county, a
wrestler who treats a body slam as a warm greeting, and a tinkerer whose every move is "a
prototype, mind you" — brawl it out over best-of-three rounds, and share a jar of cider
afterward.

**Desktop Edition** — built for a landscape desktop window at 1536 × 864.

![Jubal Strum versus Ceecee Ashwood on the County Fair arena](screenshots/gameplay.png)

---

## Run it

The game is static files with **zero build steps**. From this folder:

```bash
python3 -m http.server 8000
```

then open <http://localhost:8000>.

> Opening `index.html` directly via `file://` will not work — the game fetches
> `assets/manifest.json` and the asset metadata, which browsers block on `file://`.
> The game shows an explicit error panel telling you this if it happens.

---

## Controls

### Keyboard — every binding below is remappable in **Settings → Controls**

| Action | Player 1 | Player 2 |
| --- | --- | --- |
| Walk left | `A` | `←` |
| Walk right | `D` | `→` |
| **Block** | hold the direction **away** from your opponent | hold **away** |
| Dash / retreat | double-tap `D` / `A` | double-tap `→` / `←` |
| Light attack | `F` | `Numpad 1` |
| Heavy attack | `G` | `Numpad 2` |
| Special | `H` | `Numpad 3` |
| Throw | `T` | `Numpad 0` |
| Super (meter full) | `H` + `G` | `Numpad 3` + `Numpad 2` |

### System keys

| Key | Action |
| --- | --- |
| `Enter` | Confirm / Rematch |
| `Esc` | Pause · back out of any screen · leave the result screen |
| `M` | Mute all audio |
| `F1` | How To Play |
| `F3` | Toggle hitbox debug view |

### Gamepad (both players, standard mapping)

D-pad or left stick to move · **A** Light · **B** Heavy · **X** Special · **Y** Throw ·
**RB** Super · **Start** Pause. Pads are claimed in connection order; Settings shows which pad
is bound to which player.

---

## The Holler System

There are **no motion inputs**. Every special is one button press with an optional direction
held, so anybody can perform every move on their first try:

| Input | Move |
| --- | --- |
| `Special` | **Special I** — usually a projectile or a ranged control tool |
| `Forward` + `Special` | **Special II** — the advancing pressure tool |
| `Back` + `Special` | **Special III** — reversal, anti-air, or counter |
| `Special` + `Heavy` at full meter | **Super** — one per fighter, cinematic, big damage |

**No jumping or crouching.** Barnyard Brawler is deliberately a *grounded footsies fighter* —
spacing, dashes, throws and the Holler System carry the depth. The central rock-paper-scissors
is **strike beats throw · throw beats block · block beats strike**.

---

## The roster

| Fighter | Archetype | HP | Strengths | Weaknesses |
| --- | --- | --- | --- | --- |
| **Jubal Strum** — *The Six-String Sledge* | Reach Zoner | 1010 | Unmatched poke range · Strongest neutral game · Safest whiffs at max range | Third-lowest health · Long recovery when he misses · Genuinely bad up close |
| **Sprocket Thibodeaux** — *The Bayou Wrench* | Turtle / Setup | 1035 | Best defensive toolkit · Fastest projectile in the game · High health for her size | Shortest reach in the roster · Poor mobility · Must earn every inch of ground |
| **Hollis Braddock** — *The Hog Whisperer* | Armored Rushdown | 1055 | Armor on his approach · High health · Terrifying forward pressure | Very wide hurtbox · Punished hard when his armor is baited · Long stopping distance |
| **Ceecee Ashwood** — *Mamaw* | Tiny Zoner | 990 | Smallest hurtbox in the game · Best anti-air · Fastest normals | Lowest health in the roster · Lowest damage per hit · Weak forward mobility |
| **Delphie Kreech** — *Landslide* | Grappler | 1070 | Highest health and damage · The only command grab · Wins every trade | Slowest walk speed · No real projectile answer · Largest hurtbox in the game |
| **Orbin Fitch** — *The Holler Tinkerer* | Speed / Tricky | 1000 | Fastest walk and dash · Only projectile-immune approach · Best at escaping pressure | Lowest damage output · Second-lowest health · Every tool is a hard commitment |

Every fighter's full move list, with inputs and damage, is on the **How To Play → Roster**
screen and on the character-select screen.

![Character select with the full move list](screenshots/character-select.png)

Health values above are read from `src/data/fighters.js` and reflect the six measured
balance passes recorded in the build journal.

---

## Features

- **Single player vs CPU** with three difficulties (Sunday Stroll / County Fair / Blue Ribbon)
  and **two-player local versus** on one keyboard or two gamepads
- Best-of-three rounds, 99-count timer, health bars with delayed chip ghosts, super meters
- Blocking with chip damage on specials, **unblockable throws with a tech window**, hit
  reactions, knockdowns, counter-hits, combo counter with damage scaling
- 8-frame input buffering, per-hit hit-stop, KO slow-motion, super freeze with letterboxing
- Three parallax arenas with a distance-driven camera

![Kreech Ridge arena](screenshots/arena-ridge.png)
- Title / How To Play / Settings / character select / arena select / pause / rematch flow
- Full keyboard remapping for both players, audio sliders, mute, and a Reduce Motion option
  that also respects `prefers-reduced-motion`
- Visible focus ring on every menu item, an ARIA live region announcing screen changes, and a
  screen-reader instructions block
- 100 % WebAudio-synthesised sound and procedural music — **zero audio files**

### Fair AI

The CPU reads only what a human can see — positions, states, animation frames — through a
delayed snapshot buffer sized by its difficulty's reaction time (22 / 14 / 8 frames). It never
reads your input buffer, and it acts through the exact same input structure a keyboard or
gamepad produces. It gets no extra meter, damage or speed.

---

## Credits

Art generated with agent-sprite-forge skills via OpenAI Codex; design & code by Claude Fable 5 (Claude Code)

The public build includes a sanitized runtime asset manifest at
[`assets/manifest.json`](assets/manifest.json). Internal generation prompts, worker identifiers,
repair notes, local processing paths, and Forge journals are deliberately excluded.

### Originality

Every name, silhouette, costume, move name, input scheme, arena, logo, UI layout, sound and
piece of art in this game is original to this project. Nothing here derives from, is named
after, or visually references any existing fighting-game franchise. The only things drawn from
the genre at large are uncopyrightable mechanics common to all fighting games — health bars,
rounds, timers, blocking, throws, hitstun — and the special-move input system is deliberately
built on Direction + Special rather than any motion-input idiom.
