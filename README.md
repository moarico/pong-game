# Rocket Arena

A Rocket League–style car soccer game that runs in the browser. It has 3D graphics, physics modelled on the real game, CPU opponents, **local 2-player split screen**, and full **Xbox controller** support. There are five maps, from a coastal city stadium to an indoor basketball court and the surface of Mars.

![Gameplay at sunset](docs/gameplay-sunset.jpg)

| Main menu | 2-player split screen |
| --- | --- |
| ![Menu](docs/menu.jpg) | ![Split screen](docs/split-screen.jpg) |

| Thunderstorm at night | Goal explosion |
| --- | --- |
| ![Storm](docs/gameplay-storm.jpg) | ![Goal explosion](docs/goal-explosion.jpg) |

| Basketball court | The ending |
| --- | --- |
| ![Basketball court](docs/map-hoops.jpg) | ![The winner's car beside the trophy](docs/night-show.jpg) |

| Neon City | Red Planet |
| --- | --- |
| ![Neon City](docs/map-neon.jpg) | ![Red Planet](docs/map-mars.jpg) |

## Features

- **Physics close to the real game.** It uses Rocket League's units and numbers: 2300 uu/s top speed, boost, supersonic, jump and double jump, flips and dodges, air roll, powerslide, and Psyonix-style ball hits. Cars can drive up the curved walls. The ball bounces and spins realistically.
- **Full soccar arena.** Standard field size with the corner walls and goals. All 34 boost pads are in their real positions: 6 big pads give 100 boost and 28 small pads give 12.
- **Game modes**: Soccar (standard), **Basketball** (raised hoops on the indoor court), **Heatseeker** (after every touch the ball homes in on a goal and curves in on its own) and **Rumble** (power-ups such as grappling hooks and tornadoes). Details are below.
- **Ways to play**
  - *Play vs CPU*: 1v1, 2v2 or 3v3 against bots with three skill levels (Rookie, Pro, All-Star).
  - *2 Players — Versus*: split screen, Player 1 (blue) vs Player 2 (orange). You can fill the teams with bots for 2v2 or 3v3.
  - *2 Players — Co-op*: split screen, both players on blue against CPU opponents.
- **Match rules.** Kickoff countdown, 3/5/7-minute or unlimited matches, and a golden-goal overtime. Time runs out only once the ball touches the ground. Goal explosions are followed by an instant replay. Supersonic hits demolish cars. The post-game screen shows stats (score, goals, assists, saves, shots, demos) and an MVP.
- **Five maps.** City Stadium (grass, by the bay), Basketball Court (indoors on hardwood; in Soccar and Rumble you score through raised hoops with rims, nets and backboards), Neon City, Red Planet and Frozen Rink. **Random** picks a different map every match, rematches included. The basketball, neon and Mars maps bring their own light, so Time of day does not apply there.
- **Sky, time of day and weather.** The sky is rendered live, with moving clouds that glow gold toward the sun, sun, moon and stars, and it lights the whole scene. A film-style colour grade finishes the picture. Pick sunset, day, night or a full day-night cycle (a day lasts 8 minutes). Weather can be clear, cloudy, rain, thunderstorm (lightning bolts, flashes and thunder) or thick fog. Rain soaks the pitch and makes it shinier.
- **Stadium details from the reference photos.** Tyre marks are torn into the grass and dirt flies off the wheels. Cars have racing numbers on the doors. Big score screens show "GOAL!!" and fire jets go off when someone scores. Flags wave over the stands, chevrons glow on the walls, and searchlights sweep the sky at night.
- **Easy on the eyes.** Turns are eased and speed-limited, the zoom stays fixed, and bounces, flips and ramps do not move the view. **Tilt up with the ball** (Off, Gentle, Full) and **Camera shake** are in Settings.
- **A living city outside.** Landmark towers, a turning Ferris wheel, a roller coaster, hot air balloons, and after dark searchlights and distant fireworks. Red Planet has its own colony with domes, a rocket and a ringed planet.
- **Play with AI** (only when the game runs as a Claude artifact). Everything is optional and uses the player's own Claude plan.
  - *Build me a match:* pick, say or type an idea; Claude sets the rules, map, weather and rivals. *Design my car* does the same for the garage.
  - *Commentators:* Milo and Juno call the match with voices or captions. The lines for the next goal are written ahead of time, so they come at once. The same request lets a CPU team change tactics after a goal.
  - *Ask the coach:* after a match Claude reads how you really drove, gives three tips and builds a drill for the weakest one.
- **HUD in Rocket League style.** Score and clock bar, circular boost meter, name plates, a minimap of the pitch with your coordinates, and a ball cam / car cam indicator.
- **Sound effects** for the engine, boost, hits, goals and the crowd. All of them are generated in code, so no audio files are needed.
- **Controller rumble** on hits, bumps, demolitions and goals.
- **Four different endings.** They come up in random order, and none repeats until you have seen them all. Pick a favourite, or turn them off, under **Ending** in **Settings**. **A**, **Space** or **Start** skips.
  - *Night show:* the lights go out, the winners drift a ring of fire around the trophy, and thousands of drones draw the winning car over the city before it dives back in.
  - *Big jump:* ramps rise out of the pitch and the winners fly through hoops of fire over the losing team's parked cars.
  - *Last hit:* the ball leaves at sunset and comes back at night as a burning giant. One car goes up to meet it.
  - *Twister:* a storm carries the losing team off. The winner rides the wall of it to the top.

## Playing

### Quick start

Open `index.html` in Chrome, Edge or Firefox. No install or build is needed because the compiled game (`dist/game.js`) is already in the repo.

You can also serve the folder:

```bash
npm start          # serves the folder on http://localhost:8080
```

### On an Xbox

1. Host the game online. The easiest way is **GitHub Pages**: on GitHub open *Settings → Pages*, then choose *Deploy from a branch* with the `main` branch and the `/ (root)` folder.
2. On the Xbox, open **Microsoft Edge** and go to your Pages URL (`https://<user>.github.io/<repo>/`).
3. Pick **⛶ Fullscreen** in the main menu, or use Edge's full-screen option. Then play with your controllers.

The game uses the browser's Gamepad API, which works with Xbox One and Xbox Series controllers in Edge, Chrome and Firefox. On a PC, connect the controllers over USB or Bluetooth and press any button so the browser detects them.

### On a TV from your phone

1. Pair the Xbox controller with the phone in its Bluetooth settings.
2. Mirror the phone to the TV and turn it sideways.
3. Open the game and tap the screen once.

**Full screen on an iPhone:** iPhones do not let a web page fill the screen. Open the hosted game in Safari, tap **Share → Add to Home Screen** (with *Open as Web App* on) and start it from the Home Screen: no browser bars.

The game lays itself out as on a computer and draws up to 1080 lines, so the TV picture is sharp. The phone stays awake during a match where the browser allows it. If the phone cannot keep up, the game lowers the resolution by itself; **Settings → Graphics** has the fixed levels.

### Two players

1. Choose **2 PLAYERS — VERSUS** (or **CO-OP vs CPU**) and set the match options.
2. On the join screen, controller players press **A**. A keyboard & mouse player clicks an empty slot or presses **Space** (WASD + mouse). A second keyboard player can press **Enter** for the arrow keys. Press **B** (controller) or **Backspace** (keyboard) to leave.
   Mixing devices works: for example one player on an Xbox controller and the other on keyboard & mouse.
3. Once both players have joined, press **A** or **Start** to kick off. The screen splits top/bottom; you can switch to side-by-side in the setup screen.

## Game modes

Pick one on the match setup screen.

- **Soccar**: standard car soccer.
- **Heatseeker**: after every touch the ball flies at the other team's goal and curves in on its own. It speeds up a little with each touch. If it hits the wall above or beside the goal, it heads back the other way. Defend by getting a touch on it.
- **Rumble**: every few seconds each player gets a random power-up, shown above the boost meter. Use it with **RB** on a controller, **F** on keyboard & mouse, or **H** for the arrow-keys player. You can also pick a single power-up type (for example "Grappling Hook only") under **Power-ups**.

| Power-up | What it does |
| --- | --- |
| 🪝 Grappling Hook | Fires a hook at the ball and reels your car in to it |
| 🪠 Plunger | Hooks the ball and pulls it to you |
| 🌪️ Tornado | Spins a tornado around your car for 5 seconds that lifts and throws the ball and nearby cars |
| 🌀 Curveball | Bends the ball's path so it curves into the other team's goal |
| 📌 Spikes | The ball sticks to your car; flip to shoot it off |
| 👢 Boot | Kicks the nearest opponent into the air |
| 💥 Power Hitter | Huge hits, and you demolish anyone you touch, for 8 seconds |
| ❄️ Freezer | Freezes the ball in place until someone touches it |

## Controls

| Action | Xbox controller | Keyboard & mouse (P1) | Keyboard (P2) |
| --- | --- | --- | --- |
| Accelerate | **RT** | W | ↑ |
| Brake / reverse | **LT** | S | ↓ |
| Steer, and pitch/yaw in the air | **Left stick** | A / D (W / S pitch) | ← / → |
| Jump; press again to double jump, or flip with a stick direction | **A** | Space or Right mouse | K |
| Boost | **B** | Left Shift or Left mouse | L |
| Powerslide; hold for air roll | **X** | C / Left Ctrl | J |
| Air roll left / right | **LB / RB** | Q / E | U / O |
| Ball cam on/off | **Y** | R or Middle mouse | I |
| Look around | **Right stick** | – | – |
| Use power-up (Rumble) | **RB** | F | H |
| Pause | **☰ Menu** | Esc | P |

In single player, both keyboard layouts and any connected controller work together.

Moves to try:
- **Flip:** jump, then press jump again while pushing the stick. Front flips add a big burst of speed.
- **Wall driving:** drive into a wall at speed and the car rides up the curve.
- **Demolition:** ram an opponent with the front of your car while boosting (above about half speed) or while supersonic, and they explode. They respawn by their goal 3 seconds later. Two boosting cars meeting head-on both explode. Teammates are safe.
- **Getting unstuck:** if you land on your roof, press jump to flip back onto your wheels.

## Settings

**Map** (City Stadium, Basketball Court, Neon City, Red Planet, Frozen Rink or Random) is picked on the match setup screen. **Time of day** (Sunset, Day, Night or Day–night cycle) and **Weather** (Clear, Cloudy, Rain, Thunderstorm or Fog) can be picked on the match setup screen or in **Settings**. **Handling** (Easy or Realistic), graphics quality, default camera, field of view, goal replays, the ending, rumble, volume and an FPS counter can be changed in **Settings**. *Easy* handling, the default, grips harder, turns tighter at speed, and eases keyboard steering in smoothly. *Realistic* uses Rocket League's exact turning and grip. The defaults are **High** on desktop and **Medium** on Xbox. Choose **Low** on slower machines. You can also force a quality level with the URL, e.g. `index.html?quality=low`.

## Development

```bash
npm install        # three.js + esbuild
npm run build      # bundles src/ into dist/game.js (commit this file so the game runs without a build)
npm run dev        # live dev server on http://localhost:8080 that rebuilds on save
npm test           # physics + game-mode unit tests and a headless bot-vs-bot simulation
npm run test:browser   # Playwright tests: 2P with simulated Xbox pads, controller + keyboard & mouse, full match flow, settings
```

### Project layout

```
index.html, style.css      page, HUD and menu styles
dist/game.js               built game (generated by `npm run build`)
src/
  main.js                  app bootstrap, main loop, settings
  config.js                arena size, physics constants, cameras, boost pad layout
  arena.js                 arena collision (signed distance field) + outline for meshes
  game.js, match/          a match: kickoff and rules, then events, replay, ending, render
  physics/                 car, ball and world simulation (fixed 120 Hz step)
  maps.js                  the list of maps and the Random pick
  physics/hoops.js         basketball rims, backboards and scoring
  physics/modes.js, modes/ Heatseeker, Rumble power-ups, Spike Rush
  ai.js, ai/               CPU players: choosing what to do, timing it, driving there
  screen.js                page size and sharpness on phones, keeping the phone awake
  input.js                 keyboard + Gamepad API (Xbox mapping, rumble)
  hud.js                   scoreboard, boost meter, messages
  menu.js, menu/           menus: garage, two-player join, settings
  audio.js, audio/         WebAudio sound effects, and the finale's own sounds
  gfx/                     everything drawn. A big part `name.js` has a folder `name/`
                           with its pieces: stadium, pitch, city, fx, maps, show (the endings)
  gfx/car/                 cars: shader, looks, wheels; real/ holds one data file per car
scripts/                   import cars, bake models and fonts
tests/                     node + Playwright tests
```

---

Rocket Arena is a fan-made, non-commercial tribute. It is not affiliated with or endorsed by Psyonix or Epic Games. "Rocket League" is a trademark of Psyonix LLC.
