# Stormdrop

A battle royale that runs in the browser: 20 to 50 players (you and bots), a dense 700 m island with eight named places, a river and a lake, looting, building, cars with boost and jumps, speedboats and jet skis, three bosses and a closing storm.

## Play

```
node server.mjs
```

Then open http://localhost:8080. There is nothing to install or build.

Works with mouse and keyboard or a controller. The full list is under **Controls** in the game.

## Code

| Folder | What is in it |
| --- | --- |
| `js/config.js` | Every tuning number: weapons, storm, movement, loot odds |
| `js/core` | Renderer, asset packs, collision, sound, input |
| `js/core/shaders` | Shader code: shared lighting, surface effects (noise relief, soft shadows, caustics), the look of each surface, and mist and contact shade |
| `js/core/mirror.js` | Reflections in the water |
| `js/core/anim.js`, `limbs.js`, `bones.js`, `people.js` | Poses, foot planting and aiming, the skeleton, drawing characters |
| `js/world` | Island, terrain, nature, building pieces and floor plans |
| `js/world/towns.js` + `towns/` | Towns: houses, furniture, streets, and joining props into meshes |
| `js/world/landmarks.js` + `landmarks/` | Park, harbour, lighthouse, rift, waterfall and other sights |
| `js/game` | Storm, player, bots, bosses, loot, cars, boats, effects |
| `js/game/match.js` + `match/` | Match rules: shooting, damage, building, camera, drawing |
| `js/ui` | HUD, maps, menus, item pictures |
| `css` | `base`, `hud` and `menus` styles |
| `assets` | Models, textures, sounds and music |

`match.js`, `towns.js`, `landmarks.js`, `anim.js`, `hud.js` and `cars.js` hold the class itself. Larger groups of its methods sit in their own files and are added at the bottom with `Object.assign(Match.prototype, Shooting, ...)`. Aim to keep each file under about 20 KB.

Graphics quality sets `FX` in every shader: 0 on Low (none of the extra effects), 1 on Medium, 2 on High (more samples, larger reflection).

See [CREDITS.md](CREDITS.md) for the art and sound sources.
