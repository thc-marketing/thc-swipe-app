const PROD_HOST = "thc-swipe-app.thc-girls.workers.dev";
function secure(response) {
  const h = new Headers(response.headers);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("X-Robots-Tag", "noindex, nofollow");
  h.set("Content-Security-Policy", "frame-ancestors 'none'; object-src 'none'; base-uri 'self'");
  return new Response(response.body, {status: response.status, statusText: response.statusText, headers:h});
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Prevent release-candidate preview hostnames from accessing the production frontend.
    if (url.hostname !== PROD_HOST) return secure(new Response("Production release candidate is not available on this hostname.", {status: 403, headers: {"Cache-Control": "no-store"}}));
    {
      if (!["GET","HEAD"].includes(request.method)) return secure(new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD","Cache-Control":"no-store"}}));
      if (env.PROD_PAGE_LIMIT && (request.headers.get("Sec-Fetch-Mode")==="navigate" || /\.html$/i.test(url.pathname) || url.pathname==="/")) {
        const ip=request.headers.get("CF-Connecting-IP");
        if (ip) {
          const {success}=await env.PROD_PAGE_LIMIT.limit({key:ip});
          if (!success) return secure(new Response("Too many requests",{status:429,headers:{"Retry-After":"60","Cache-Control":"no-store"}}));
        }
      }
    }
    if (url.pathname === "/downloads/tokyo-after-dark.apk") {
      const asset = env.ASSETS && await env.ASSETS.fetch(request);
      if (!asset || ![200,206,304].includes(asset.status) || /text\/html/i.test(asset.headers.get("Content-Type") || "")) {
        return secure(new Response("Android APK is not available.", {status:404, headers:{"Cache-Control":"no-store"}}));
      }
      const headers = new Headers(asset.headers);
      headers.set("Content-Type", "application/vnd.android.package-archive");
      headers.set("Content-Disposition", 'attachment; filename="Tokyo-After-Dark.apk"');
      headers.set("Cache-Control", "no-store");
      return secure(new Response(asset.body, {status:asset.status, statusText:asset.statusText, headers}));
    }
    let response;
    if (env.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request);
      if (assetResponse.status !== 404) response=assetResponse;
    }
    if (!response) response=url.pathname.startsWith("/api/") ? Response.json({error:"API endpoint not found"},{status:404}) : new Response("Page not found",{status:404,headers:{"content-type":"text/plain; charset=utf-8"}});
    return secure(response);
  }
};
