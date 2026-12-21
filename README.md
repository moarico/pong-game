# Stormdrop

A battle royale that runs in the browser: 20 to 50 players (you and bots), a 1 km island with ten named places, looting, building, cars and a closing storm.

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
| `js/core` | Renderer, asset packs, animation, collision, sound, input |
| `js/world` | Island, terrain, buildings, towns |
| `js/game` | Match rules, player, bots, loot, cars, effects |
| `js/ui` | HUD, menus, item pictures |
| `assets` | Models, textures, sounds and music |

See [CREDITS.md](CREDITS.md) for the art and sound sources.
