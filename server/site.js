// The website's front door: files come from Pages, /api/s/ goes to the club (profiles, leaderboards), the rest of /api to the live worker.
export default { async fetch(req, env) { const p = new URL(req.url).pathname; return p.startsWith('/api/s/') && env.CLUB ? env.CLUB.fetch(req) : p.startsWith('/api/') ? env.LIVE.fetch(req) : env.ASSETS.fetch(req); } };
