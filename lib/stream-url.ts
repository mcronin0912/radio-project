/**
 * Helpers for choosing how to load a station stream in the browser / Electron.
 */

export function isHlsUrl(streamUrl: string): boolean {
  try {
    const u = new URL(streamUrl);
    return (
      /\.m3u8$/i.test(u.pathname) ||
      /\/hls\//i.test(u.pathname) ||
      u.searchParams.get("type") === "m3u8"
    );
  } catch {
    return /\.m3u8(\?|$)/i.test(streamUrl) || /[?&]type=m3u8(?:&|$)/i.test(streamUrl);
  }
}

/** Same-origin HLS URL so playlists and segments are not blocked by CORS. */
export function hlsPlaybackUrl(streamUrl: string): string {
  const source = streamUrl.startsWith("http://")
    ? `https://${streamUrl.slice("http://".length)}`
    : streamUrl;
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return `${basePath}/api/hls?url=${encodeURIComponent(source)}`;
}

/**
 * URL passed to <audio> / hls.js:
 * - HLS goes through `/api/hls`, which rewrites playlist URLs so segments stay reachable.
 * - HTTP progressive streams use same-origin `/api/stream` (or external proxy).
 * - HTTPS progressive can use the proxy too (CORS / Safari analyser).
 */
export function streamPlaybackUrl(streamUrl: string): string {
  if (isHlsUrl(streamUrl)) {
    return hlsPlaybackUrl(streamUrl);
  }

  const encoded = encodeURIComponent(streamUrl);
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const external = process.env.NEXT_PUBLIC_STREAM_PROXY_URL?.trim().replace(/\/$/, "");
  if (external) {
    return `${external}?url=${encoded}`;
  }
  if (basePath) {
    return streamUrl;
  }
  return `/api/stream?url=${encoded}`;
}
