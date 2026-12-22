// Relay for the backend's weather and mandi-price requests.
//
// The backend runs on Render's free plan, outside India, on shared addresses:
// Open-Meteo answers it with 429 (rate limit used up by other apps) and
// api.data.gov.in refuses it with 403. This function runs in Vercel's Mumbai
// region (see vercel.json) and fetches on the backend's behalf.
//
// Only GET requests to the hosts below are relayed, so it is not an open proxy.
// Called as /api/relay/<host>/<path>?<query> (rewritten to ?host=&path= in vercel.json).

const ALLOWED_HOSTS = new Set([
  'api.open-meteo.com',
  'archive-api.open-meteo.com',
  'geocoding-api.open-meteo.com',
  'api.data.gov.in',
]);

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Only GET is relayed' });
    return;
  }

  const url = new URL(req.url, 'http://relay.local');
  let host = url.searchParams.get('host');
  let path = url.searchParams.getAll('path').join('/');
  if (!host) {
    // Fallback if the platform passes the original path instead of the rewritten query.
    const m = url.pathname.match(/^\/api\/relay\/([^/]+)\/?(.*)$/);
    if (m) { host = m[1]; path = m[2]; }
  }
  if (!host || !ALLOWED_HOSTS.has(host)) {
    res.status(400).json({ error: 'Host not allowed' });
    return;
  }

  url.searchParams.delete('host');
  url.searchParams.delete('path');
  const safePath = String(path || '').replace(/^\/+/, '').split('/').filter((s) => s && s !== '..').join('/');
  const target = `https://${host}/${safePath}${url.searchParams.toString() ? `?${url.searchParams}` : ''}`;

  try {
    const upstream = await fetch(target, {
      headers: { Accept: 'application/json', 'User-Agent': 'AgriVision/1.0 (relay)' },
      signal: AbortSignal.timeout(55000),
    });
    const body = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.send(body);
  } catch (err) {
    res.status(502).json({ error: `Relay could not reach ${host}: ${err.message}` });
  }
}
