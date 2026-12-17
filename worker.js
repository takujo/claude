// 株探ダッシュボード用 自前CORSプロキシ (Cloudflare Workers)
// 使い方: https://<your>.workers.dev/?url=<エンコード済みURL>
const ALLOW = [
  "kabutan.jp",
  "finance.yahoo.co.jp",
  "query1.finance.yahoo.com",
  "query2.finance.yahoo.com",
  "minkabu.jp",
  "kabuyoho.jp",
];

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
};

const text = (body, status) =>
  new Response(body, {
    status,
    headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8" },
  });

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "GET") return text("Method not allowed", 405);

    const target = new URL(request.url).searchParams.get("url");
    if (!target) return text("Missing ?url=", 400);

    let u;
    try { u = new URL(target); } catch { return text("Bad url", 400); }
    if (u.protocol !== "https:") return text("Only https allowed", 400);
    if (!ALLOW.some((d) => u.hostname === d || u.hostname.endsWith("." + d)))
      return text("Host not allowed", 403);

    // 呼び出し側のキャッシュ破り用パラメータ(_t=)は上流に渡さない
    u.searchParams.delete("_t");

    try {
      const res = await fetch(u.toString(), {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
          "Accept-Language": "ja,en-US;q=0.7,en;q=0.3",
          "Referer": u.origin + "/",
        },
        cf: { cacheTtl: 60, cacheEverything: true }, // 長くしたい時は 300 など
      });
      if (!res.ok) return text("Upstream error: " + res.status, 502);
      return new Response(res.body, {
        status: 200,
        headers: {
          ...CORS,
          "Content-Type": res.headers.get("Content-Type") || "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=60",
        },
      });
    } catch (e) {
      return text("Upstream error: " + (e && e.message ? e.message : e), 502);
    }
  },
};
