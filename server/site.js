// The website's front door: files come from Pages, /api goes to the live worker.
export default { async fetch(req, env) { return new URL(req.url).pathname.startsWith('/api/') ? env.LIVE.fetch(req) : env.ASSETS.fetch(req); } };
