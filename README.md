<div align="center">

# HYDGP · Hyderabad Grand Prix

**A 3D open-wheel racing game set in Hyderabad. It runs in your browser, on a computer or a phone.**

[**Play it now at hydgp.pages.dev**](https://hydgp.pages.dev)

[![Check](https://github.com/vyas-t/HYDGP/actions/workflows/check.yml/badge.svg)](https://github.com/vyas-t/HYDGP/actions/workflows/check.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-f63d1c)](LICENSE)
[![three.js](https://img.shields.io/badge/three.js-r180-black?logo=threedotjs)](https://threejs.org)
[![Cloudflare](https://img.shields.io/badge/hosted%20on-Cloudflare-f38020?logo=cloudflare&logoColor=white)](docs/DEPLOY.md)

![A race at Charminar](docs/screenshots/race-charminar.jpg)

</div>

Race one of 14 cars through the neon night, past Charminar, around Hussain Sagar and under the towers of HITEC City. Take on 13 computer drivers, share a six-digit room number with friends, or turn your phone into the steering wheel. There is nothing to install.

## Features

- **Five Hyderabad circuits**, each with its own landmarks, corners and grandstands.
- **Seven teams with two cars each**, from Tollywood Racing to Dum Biryani Express. All made up, like the sponsors on the walls.
- **13 rivals** that follow the racing line, look for a way past and drive the same car model as you. Three levels: Sleepy, Normal and Mass.
- **Championship:** all five circuits in a row, with points and a champion. Alone or in a room.
- **Design your own car** with your choice of colours, pattern, finish and sponsors.
- **Leaderboards, levels and a daily challenge.** Unlock helmets and titles as you drive.
- **Guided tour** for new players, and **watch the others** after you finish.
- **Friends** to compare with, and a **ghost car** to chase: your own best lap or a friend's.
- **Optional Google sign-in** keeps your progress on more than one device. Guests can play everything, and the game never sees your email address.
- **Online rooms** for up to eight players. The host picks the circuit, laps, light and weather. Computer cars fill the grid. Tease the others with quick reactions such as "Side ivvu mama!"
- **Your phone as the controller.** Scan a QR code and steer with your thumbs or by tilting.
- **Two ways to drive:** Easy with driving aids, or Realistic with manual gears and wings.
- **Night races** under floodlights and neon, plus day, golden hour, sunset and noon.
- **Glowing arrows** on the barriers show which way every turn goes.
- **Tyre wear and pit stops.** Every car loses grip lap by lap. Stop for fresh tyres, a full battery and a push out of the pits. In races of three laps or more, stop after lap 1 or be called in after lap 2.
- **Race films:** an introduction before the start and a podium celebration after it.
- **Automatic quality** that adjusts the graphics to keep the race smooth.
- **Dry, wet and changing weather.**
- **Fifteen cameras**, including cockpit, helmet and helicopter views.
- **Recorded sounds** for engines, tyres and crowd, plus an announcer with 243 lines and a Hyderabadi sense of humour.

## The circuits

| | Circuit | Lap | What to look for |
| :---: | --- | ---: | --- |
| ![HITEC City](docs/screenshots/circuit-hitec.jpg) | **HITEC City** | 3.7 km | Round tower, cable bridge and metro. Corners include Stack Overflow and Debug Bend. |
| ![Charminar](docs/screenshots/circuit-charminar.jpg) | **Charminar** | 5.6 km | Old city streets and the Musi river. Watch out for Laad Hairpin. |
| ![Hussain Sagar](docs/screenshots/circuit-sagar.jpg) | **Hussain Sagar** | 5.0 km | Full speed around the lake and its Buddha statue. |
| ![Durgam Cheruvu](docs/screenshots/circuit-durgam.jpg) | **Durgam Cheruvu** | 4.7 km | Glass towers around the secret lake. |
| ![Golconda Fort](docs/screenshots/circuit-golconda.jpg) | **Golconda Fort** | 5.0 km | Around the old fort, from Clap Corner to Cannon Curve. |

The circuit and race pictures on this page were taken in earlier versions, so some details look different now.

## Screenshots

![Opening screen](docs/screenshots/home.jpg)

| | |
| --- | --- |
| ![The field at HITEC City](docs/screenshots/race-hitec.jpg) | ![Opening screen on a phone](docs/screenshots/home-phone.jpg) |
| ![Racing at Hussain Sagar](docs/screenshots/race-sagar.jpg) | ![Racing on a phone](docs/screenshots/phone.jpg) |

![Pit stop](docs/screenshots/pit-stop.jpg)

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Steer | Left and right arrows, or A and D | Left stick |
| Gas | Up arrow or W | Right trigger |
| Brake | Down arrow, S or Space | Left trigger |
| Battery boost | Shift | A |
| Change camera | C, or 1 to 0 | Y |
| Look back | V | B |
| Gear up and down (Realistic) | E and Q | Right and left bumper |
| Open the wings (Realistic) | F | X |
| Pit stop: yes or skip | B or X | |
| Quick reaction in a room | T, then 1 to 8 | |
| Back on track | R | |
| Horn | H | |
| Sound on or off | M | |
| Pause | P or Esc | Menu |

On a phone you get a steering wheel and pedals on the screen. You can switch to arrows or tilt, and change their size.

**Use a phone as the controller:** on the big screen, open **Phone controller**, then scan the code with your phone.

**Race with friends:** open **Multiplayer**, create a room and share its number.

## Run it on your computer

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/vyas-t/HYDGP.git
cd HYDGP
npm install
npm start
```

Then open <http://127.0.0.1:8788>. Online rooms, profiles and leaderboards work here too, with an empty database that is gone when you stop.

| Command | What it does |
| --- | --- |
| `npm start` | Runs the entire site locally, with its servers |
| `npm run check` | Checks that every script parses and every file is there |
| `npm test` | Tests the rooms, championship, phone link, profiles and leaderboards |
| `npm run build` | Puts the website together in `dist/` |

To host your own copy, follow [docs/DEPLOY.md](docs/DEPLOY.md).

## How it's built

| Part | Made with |
| --- | --- |
| Game | Plain JavaScript modules and [three.js](https://threejs.org). No framework, no build step. |
| Driving | Its own tyre and downforce model, at 240 steps a second |
| Models | Shapes built in code, plus models made and shaded with [Blender](https://www.blender.org) scripts |
| Online | Cloudflare Workers and Durable Objects over WebSockets |
| Profiles | A Cloudflare Worker with a D1 database |
| Phone link | WebRTC, with the server as a fallback |

```text
game/      the game, exactly as served on the website
server/    rooms and phone link, and profiles in server/club/ (Cloudflare Workers)
blender/   scripts that made the models
scripts/   local server, checks and website build
test/      tests for the servers
docs/      how it works, how to deploy, screenshots
```

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains each part.

## Good to know

- The game needs a browser with WebGL 2. If it feels slow, choose Low or Medium under Graphics.
- Frame rates haven't been measured, and tilt steering and the QR scan haven't been tested across real phones yet. [Reports](https://github.com/vyas-t/HYDGP/issues) with your device and browser help a lot.
- Rain changes the picture, not the grip.

## Credits and licence

The **code** is under the [MIT licence](LICENSE). The **song, pictures, models, sounds, voices and fonts are not**: each has its own terms, listed in [ASSETS.md](ASSETS.md). Sound authors are credited in [game/snd/CREDITS.txt](game/snd/CREDITS.txt).

Voices by [elevenlabs.io](https://elevenlabs.io). 3D engine: [three.js](https://threejs.org).

HYDGP is a fan project. It has no connection to Formula 1, the FIA, any racing team or the places shown. All teams, drivers and sponsors are made up.
