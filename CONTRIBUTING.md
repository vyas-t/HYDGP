# Contributing

Bug reports and small, focused pull requests are welcome.

1. Install [Node.js](https://nodejs.org) 22 or newer, then run `npm install` and `npm start`.
2. Make your change and drive a few laps, on a phone too if you touched the controls.
3. Run `npm run check` and `npm test`.
4. Open a pull request that says what changed. Add before and after screenshots if it changes the picture.

## Good to know

- The game has no build step. The files in `game/js/` are what the browser runs.
- Driving lives in `physics.js`, `rivals.js` and `track.js`. Drawing code must not change how the car drives.
- Weather changes the picture only, never the grip.
- Sounds are recordings, not synthesised. Add the author and licence to `game/snd/CREDITS.txt` and [ASSETS.md](ASSETS.md).
- Teams and sponsors stay made up. No real brands or logos.
- If you change the car's shape, its contact shading has to be baked again. See [blender/README.md](blender/README.md).
- If you change the import map in `index.html`, `npm run check` prints the new hash for `game/_headers`.
