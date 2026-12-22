# Minecraft JS: Island of Legends

A 3D voxel adventure that runs in the browser. Fan-made, not affiliated with Mojang or Microsoft.

**To play:** download the whole folder and open `index.html`. It needs the `css` and `js` folders beside it, and an internet connection to load three.js.

## Where things are

| Folder | What's in it |
| --- | --- |
| `css/` | Menus, hotbar and touch buttons |
| `js/world/` | Blocks, textures, terrain, castles and bases, water, lava, fire, weather |
| `js/graphics/` | Materials, sky, clouds, particles, day and night, final image |
| `js/models/` | The sculpting toolkit, surfaces, people and weapons |
| `js/vehicles/` | Jets and ships: their models, placement and controls |
| `js/bosses/` | One file per boss, plus combat, cut-scenes and the roster |
| `js/things/` | Arrows and rockets, explosions, the coaster |
| `js/player/` | Movement, hands, keyboard, touch and gamepad |
| `js/ui/` | Hotbar, sound, discoveries |
| `js/main/` | Chunk loading, title screen, main loop |

## Editing

The files are plain scripts sharing one scope, so the game still opens without a server or build step. `index.html` loads them in order: code that runs while the page loads can only use files above it. Names must be unique across all files. Add a new file with a `<script>` tag in `index.html`.
