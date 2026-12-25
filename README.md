# Voxel in Blood

A block game in first person, written in [Blood](https://github.com/anomalyco/blood) and WebAssembly. Explore mountains, beaches and caves, break blocks, build, and craft.

> **Study project.** It has no connection with Mojang or Microsoft, and is not endorsed by them. Minecraft is a trademark of Mojang. This is an original game: the name, code, blocks, textures and world are its own, and nothing was copied from Minecraft.

The textures are painted by code, with no image files.

> Blood is in pre-alpha and changes without compatibility. The project pins version 0.0.21 in `workspace.blood`.

## Run

On macOS 15 or newer, with Apple Silicon and the Xcode command line tools:

```sh
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh
sh install.sh --version 0.0.21
brew install llvm lld   # Apple's clang cannot emit WebAssembly
```

Build, then open <http://127.0.0.1:3000>:

```sh
./build.sh
dist/server
```

`PORT=8080 dist/server` uses another port.

## Play

You need a keyboard and a browser with WebGL 2.

| Control | Action |
|---|---|
| WASD | move |
| Mouse or arrows | look |
| Space / Shift | jump or swim / run |
| Left button or F | mine (hold) |
| Right button or G | place |
| 1–9, 0, - or wheel | choose a block |
| C | craft the selected block |
| Esc | pause |

| Recipe | Material | Makes |
|---|---|---|
| Plank | 1 log | 4 |
| Brick | 1 clay + 1 basalt | 2 |
| Lantern | 1 crystal + 1 log | 2 |

A day lasts five minutes. Crystals sit in the deep parts, often exposed in caves. A hole dug beside water floods. The world is saved in the browser when you pause and every five seconds.

## How it works

Blood handles all the game logic; JavaScript only reads input and draws.

| File | What it does |
|---|---|
| [`game/world.blood`](game/world.blood) | the world, 256 × 64 × 256 blocks, one byte each |
| [`game/noise.blood`](game/noise.blood), [`generation.blood`](game/generation.blood) | relief, sea, dunes, snow, caves, crystals and trees, from a seed |
| [`game/texture.blood`](game/texture.blood) | the block textures, painted with noise |
| [`game/physics.blood`](game/physics.blood) | walking, jumping, swimming and bumping into blocks |
| [`game/aim.blood`](game/aim.blood) | the block the player is looking at |
| [`game/actions.blood`](game/actions.blood) | mining, placing and crafting |
| [`game/mesh.blood`](game/mesh.blood) | the visible faces, with corner shading and lantern light |
| [`game/exports.blood`](game/exports.blood) | the functions JavaScript calls |
| [`web/`](web) | page, input, effects and WebGL 2 drawing |
| [`server/`](server/main.blood) | file server, also written in Blood |

The world and the player state are vectors in WebAssembly memory, which JavaScript reads directly. The saved world stores only the seed and the changed blocks.

## Tests

```sh
blood test game
```

## Limits

- Single player only, no enemies.
- The world has a fixed size, is surrounded by sea, and the water does not flow.
- No touch controls or sound.
