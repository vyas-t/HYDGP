# Put it online

HYDGP runs on Cloudflare: [Pages](https://developers.cloudflare.com/pages/) serves the game, and a [Worker](https://developers.cloudflare.com/workers/) with Durable Objects runs the online rooms. It is built to fit the free plan.

## Only the solo game

The `game/` folder is a complete static site. Upload it to any web host. Everything works except online rooms and the phone controller. Some hosts ignore the `_headers` file, which is fine.

## With rooms and phone controller

1. Run `npm install`, then sign in with `npx wrangler login`.
2. Pick your own names. In `server/wrangler.jsonc` change `name` (the Worker). In `wrangler.jsonc` change `name` (the website) and set `service` to your Worker's name.
3. Replace `hydgp.pages.dev` with your own address in three files: `game/js/net.js` (the constant `SITE`, otherwise rooms and the phone controller stay switched off), `game/_headers` and `game/index.html`.
4. Deploy the live server first: `npm run deploy:server`.
5. Deploy the website: `npm run deploy:site`. Wrangler offers to create the Pages project the first time.

The Worker has no public address of its own. The website reaches it through a service binding called `LIVE`.

## Limits

Live rooms count towards the free plan's daily limits. When a limit is reached, rooms stop until the next day, and the solo game keeps working. Check the current numbers in Cloudflare's [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).

`game/privacy.html` and `game/terms.html` describe hydgp.pages.dev. Rewrite them for your own site.

If you use the announcer voices, your site must stay non-commercial and keep their credit. See [ASSETS.md](../ASSETS.md).
