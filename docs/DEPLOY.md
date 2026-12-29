# Put it online

HYDGP runs on Cloudflare: [Pages](https://developers.cloudflare.com/pages/) serves the game, and a [Worker](https://developers.cloudflare.com/workers/) with Durable Objects runs the online rooms. A second Worker with a [D1](https://developers.cloudflare.com/d1/) database keeps profiles and leaderboards. It is built to fit the free plan.

## Only the solo game

The `game/` folder is a complete static site. Upload it to any web host. Everything works except online rooms, the phone controller, profiles and leaderboards. Some hosts ignore the `_headers` file, which is fine.

## The entire site

1. Run `npm install`, then sign in with `npx wrangler login`.
2. Pick your own names. In `server/wrangler.jsonc` and `server/club/wrangler.jsonc` change `name` (the Workers). In `wrangler.jsonc` change `name` (the website) and set both `service` entries to your Workers' names.
3. Replace `hydgp.pages.dev` with your own address in three files: `game/js/net.js` (the constant `SITE`, otherwise rooms and the phone controller stay switched off), `game/_headers` and `game/index.html`. Do the same in `game/robots.txt`, `game/sitemap.xml`, `game/privacy.html` and `game/terms.html`, and remove the `google-site-verification` tag from `game/index.html`.
4. Create the player database with `npx wrangler d1 create hydgp-club` and put the id it prints in `server/club/wrangler.jsonc`. Then create its tables: `npx wrangler d1 execute hydgp-club --remote --config server/club/wrangler.jsonc --file server/club/schema.sql`.
5. Deploy both servers first: `npm run deploy:server` and `npm run deploy:club`.
6. Deploy the website: `npm run deploy:site`. Wrangler offers to create the Pages project the first time.

The Workers have no public address of their own. The website reaches them through the service bindings `LIVE` (rooms) and `CLUB` (profiles).

## Google sign-in (optional)

Without it, players keep a guest profile in their browser. To turn it on, create an OAuth client for a web application in the Google Cloud console, with `https://<your address>/api/s/google/back` as its redirect address. Then add its client ID to the club Worker as a variable called `GOOGLE_ID`. No client secret is needed. The game asks Google only for the account number, not for a name or email address.

## Limits

Rooms and profiles count towards the free plan's daily limits. When a limit is reached, rooms stop until the next day, and the solo game keeps working. Check the current numbers in Cloudflare's [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).

`game/privacy.html` and `game/terms.html` describe hydgp.pages.dev. Rewrite them for your own site.

If you use the announcer voices, your site must stay non-commercial and keep their credit. See [ASSETS.md](../ASSETS.md).
