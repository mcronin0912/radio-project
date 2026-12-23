/**
 * Same-origin HLS proxy. The browser cannot read many TV playlists and
 * segments because those hosts omit CORS headers. Playlists are rewritten
 * so variant, key, map, and segment requests also come back through here.
 */

function isHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function proxyPath(absoluteUrl) {
  return `/api/hls?url=${encodeURIComponent(absoluteUrl)}`;
}

function rewritePlaylist(text, baseUrl) {
  return text
    .split(/\r?\n/)
    .map((line) => {
      if (!line.trim()) return line;
      if (line.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/gi, (_, uri) => {
          const absolute = new URL(uri, baseUrl).href;
          return `URI="${proxyPath(absolute)}"`;
        });
      }
      const absolute = new URL(line.trim(), baseUrl).href;
      return proxyPath(absolute);
    })
    .join("\n");
}

function looksLikePlaylist(text, contentType, target) {
  if (text.startsWith("#EXTM3U")) return true;
  const type = (contentType || "").toLowerCase();
  if (type.includes("mpegurl")) return true;
  try {
    return /\.m3u8$/i.test(new URL(target).pathname);
  } catch {
    return false;
  }
}

/**
 * @param {string} target
 * @returns {Promise<{ status: number, contentType: string, body: Buffer | string, playlist: boolean }>}
 */
const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function fetchHls(target) {
  const upstream = await fetch(target, {
    redirect: "follow",
    headers: {
      "User-Agent": BROWSER_UA,
      Accept: "*/*",
    },
    signal: AbortSignal.timeout(20000),
  });

  if (!upstream.ok) {
    return {
      status: upstream.status || 502,
      contentType: "text/plain; charset=utf-8",
      body: "Upstream error",
      playlist: false,
    };
  }

  const contentType = upstream.headers.get("content-type") || "application/octet-stream";
  const buffer = Buffer.from(await upstream.arrayBuffer());
  const text = buffer.toString("utf8");
  if (looksLikePlaylist(text, contentType, upstream.url || target)) {
    return {
      status: 200,
      contentType: "application/vnd.apple.mpegurl",
      body: rewritePlaylist(text, upstream.url || target),
      playlist: true,
    };
  }

  return {
    status: 200,
    contentType,
    body: buffer,
    playlist: false,
  };
}

module.exports = {
  isHttpUrl,
  proxyPath,
  rewritePlaylist,
  fetchHls,
};
