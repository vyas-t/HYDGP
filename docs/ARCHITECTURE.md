# How HYDGP works

```mermaid
flowchart LR
  subgraph Browser
    G[Game: game/js]
    P[Phone page: connect.html]
  end
  G -- pages, sounds, models --> S[Cloudflare Pages]
  P --> S
  S -- /api --> W[Worker: server/worker.js]
  S -- /api/s --> C[Worker: server/club]
  C --> B[(D1: profiles, laps, friends)]
  W --> R[(Room: one per race)]
  W --> D[(Pad: one per phone link)]
  G <-- WebSocket --> R
  G <-- WebSocket --> D
  P <-- WebSocket --> D
  P <-. WebRTC, when the network allows .-> G
```

## The game

Plain JavaScript modules, no framework and no build step. [three.js](https://threejs.org) draws the scene.

| Part | Files in `game/js/` | What it does |
| --- | --- | --- |
| Circuits | `maps.js`, `track.js` | Each circuit is plain data: centre line, height, banking, kerbs, run-off, walls and water. Physics and drawing both read it. |
| Driving | `physics.js` | Two-axle tyre model with load, downforce, slip and combined grip, at 240 steps a second. |
| Rivals | `rivals.js` | Computer drivers follow the racing line, look for a way past and avoid running into others. They drive the same car model as you. |
| Tyres and pit stop | `tyres.js`, `pit.js`, `coach.js` | Wear for every car, the choice after lap 1 and the automatic stop after lap 2, the scene in the pits, and a short tip in the first race. Laps after a stop don't count as best laps. |
| Car | `car.js`, `livery.js` | The open-wheel car and the artwork of the seven teams, drawn in code. |
| World | `world.js`, `city.js`, `nature.js`, `props.js`, `street.js`, `landmarks.js`, `kit.js` | Ground, buildings, trees, grandstands, pit lane, trackside details and the Hyderabad landmarks. |
| Smoothness | `perf.js` | Measures how long frames take and trades sharpness and reflections for speed. |
| Light and weather | `sky.js`, `shadows.js`, `reflect.js`, `weather.js`, `post.js`, `fx.js` | Sky, sun shadows, reflections, rain, final image, smoke and sparks. |
| Cameras and films | `cameras.js`, `show.js`, `spectate.js` | Driving cameras, watching the others after you finish, the film before a race and the celebration after it. |
| Sound | `audio.js`, `voice.js`, `sfx.js` | Engine loops at eight speeds, surfaces, crowd, announcer and buttons. The announcer watches the race and avoids repeating lines. |
| Screens | `town.js` (opening screen), `menu.js`, `front.js`, `lobby.js`, `main.js`, `rotate.js` | Front page, lobby, garage, race flow and settings. |
| Championship and ghost | `champ.js`, `ghost.js` | Five rounds with points, and a see-through car that repeats your best lap or a friend's. |
| Own car | `design.js`, `designer.js` | A design is one short string of numbers, so it can be saved, checked and sent to a room. |
| Online | `net.js`, `online.js`, `netcar.js`, `react.js` | Rooms, the shared race, other people's cars and quick reactions. |
| Profile | `club.js`, `clubdata.js` | Driver profile, leaderboards, daily challenge, levels and friends. |
| Phone | `connect.js`, `deck.js`, `pad.js`, `link.js` | On-screen wheel and pedals, and the link to the big screen. |

## Racing online

Every room is one [Durable Object](https://developers.cloudflare.com/durable-objects/) with a random six-digit number. It keeps the player list, the host's settings, the shared clock and the results.

- Each browser simulates its own car and sends its state to the room, which passes it on. One player's browser drives the computer cars. If that player leaves, another takes over.
- Other cars are carried forward from their last known state, and corrections are eased in.
- The server checks everything it receives: only your own car, only allowed values, with a limit on size and rate. Connections are accepted from the site's own pages only.
- A player who drops out has time to come back to the same seat.

## Profiles and leaderboards

The club Worker keeps them in a D1 database. A guest gets a profile through one cookie. Signing in with Google is optional and stores only Google's account number, never an email address or real name.

Every lap arrives with its time at each 25 metres. The server compares it with what an ideal driver can do in the same physics and refuses impossible laps. A carefully forged, believable lap could still get through. Laps on fresh tyres from a pit stop don't count.

`clubdata.js` is shared by game and server, so both agree on what each level unlocks. `npm run check` makes sure the two copies are the same.

## The phone controller

The screen asks for a code and shows it as a QR code. The code works once. After that, steering and pedals travel as ten-byte messages, directly between the two devices over WebRTC when the network allows it, and through the server when it doesn't.

## Test address

Add `?test` to the address to open the garage directly with a `KB` object in the browser console. `&map=0` to `4`, `&car=0` to `13`, `&q=low|medium|high|ultra`, `&time=` and `&sky=dry|rain|change` set the scene.
