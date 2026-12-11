const ADMIN_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin'
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const isAdmin = url.pathname === '/admin' || url.pathname === '/admin/';

    if (!isAdmin) return env.ASSETS.fetch(request);

    const res = await env.ASSETS.fetch(request);
    const headers = new Headers(res.headers);
    for (const name of Object.keys(ADMIN_HEADERS)) headers.set(name, ADMIN_HEADERS[name]);
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  }
};
