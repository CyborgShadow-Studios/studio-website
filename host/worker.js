// Gives every address the same answer GitHub Pages gave it, and answers the byte ranges that iPhones need for video.
const HOME = "cyborgshadow.com";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname === "www." + HOME || (url.protocol === "http:" && url.hostname === HOME)) {
      url.hostname = HOME;
      url.protocol = "https:";
      return Response.redirect(url.href, 301);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const get = (path) => env.ASSETS.fetch(new Request(new URL(path, url.origin), { headers: forward(request) }));
    const path = url.pathname;
    let res = await get(path.endsWith("/") ? path + "index.html" : path);
    if (res.status === 404 && !path.endsWith("/")) {
      const page = await get(path + ".html");
      if (page.status !== 404) {
        res = page;
      } else if ((await get(path + "/index.html")).status !== 404) {
        return Response.redirect(url.origin + path + "/" + url.search, 301);
      }
    }
    if (path.endsWith(".mp4") && res.status === 200) return video(request, res);
    return utf8(res);
  },
};

function utf8(res) {
  const type = res.headers.get("Content-Type") || "";
  if (!type.startsWith("text/") || type.includes("charset")) return res;
  const out = new Response(res.body, res);
  out.headers.set("Content-Type", type + "; charset=utf-8");
  return out;
}

function forward(request) {
  const headers = new Headers();
  const tag = request.headers.get("If-None-Match");
  if (tag && !request.headers.has("Range")) headers.set("If-None-Match", tag);
  return headers;
}

async function video(request, res) {
  const headers = new Headers(res.headers);
  headers.set("Accept-Ranges", "bytes");
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") || "");
  if (!range || (!range[1] && !range[2])) return new Response(res.body, { status: 200, headers });

  const bytes = await res.arrayBuffer();
  const size = bytes.byteLength;
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    headers.set("Content-Range", `bytes */${size}`);
    headers.delete("Content-Length");
    return new Response(null, { status: 416, headers });
  }
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(bytes.slice(start, end + 1), { status: 206, headers });
}
