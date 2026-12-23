#!/usr/bin/env node
/**
 * Builds the USA TV catalog from the public iptv-org United States playlist
 * and writes per-channel guides from the matching US XMLTV file.
 *
 * Proxy rebroadcast URLs are excluded. Direct HTTPS streams are kept.
 *
 * Usage: node scripts/fetch-us-channels.js
 */

const https = require("https");
const http = require("http");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { URL } = require("url");

const PLAYLIST_URL = "https://iptv-org.github.io/iptv/countries/us.m3u";
const GUIDE_URL = "https://epg.kanya.io/us/guide.xml.gz";
const CHANNELS_DB_URL = "https://iptv-org.github.io/api/channels.json";
const FEEDS_DB_URL = "https://iptv-org.github.io/api/feeds.json";
const CITIES_DB_URL = "https://iptv-org.github.io/api/cities.json";
const USER_AGENT = "RadioProject-TV/1.0";
const GUIDE_PAST_MS = 2 * 60 * 60 * 1000;
const GUIDE_FUTURE_MS = 36 * 60 * 60 * 1000;

const PROXY_HOSTS = new Set(["jmp2.uk", "www.jmp2.uk"]);

const GROUP_CATEGORY = {
  news: "news",
  sports: "sports",
  kids: "kids",
  animation: "kids",
  movies: "movies",
  series: "drama",
  comedy: "comedy",
  lifestyle: "lifestyle",
  documentary: "factual",
  education: "factual",
  music: "music",
  shop: "shopping",
  shopping: "shopping",
  entertainment: "entertainment",
  general: "general",
  classic: "entertainment",
  culture: "entertainment",
  religious: "general",
  legislative: "news",
};

function fetchBuffer(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 8) {
      reject(new Error("Too many redirects: " + url));
      return;
    }
    const mod = url.startsWith("http://") ? http : https;
    const req = mod.get(url, { headers: { "User-Agent": USER_AGENT } }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        const next = new URL(res.headers.location, url).href;
        res.resume();
        fetchBuffer(next, redirects + 1).then(resolve, reject);
        return;
      }
      if (!res.statusCode || res.statusCode >= 400) {
        reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        res.resume();
        return;
      }
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => resolve(Buffer.concat(chunks)));
    });
    req.on("error", reject);
    req.setTimeout(60000, () => {
      req.destroy();
      reject(new Error("Timeout"));
    });
  });
}

function slugify(str) {
  return (
    str
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 72) || "channel"
  );
}

function uniqueSlug(name, existing) {
  let base = `us-${slugify(name)}`;
  let slug = base;
  let n = 0;
  while (existing.has(slug)) {
    n++;
    slug = `${base}-${n}`;
  }
  existing.add(slug);
  return slug;
}

function attr(line, name) {
  const m = line.match(new RegExp(`${name}="([^"]*)"`, "i"));
  return m ? m[1] : "";
}

function categoriesFromGroup(group) {
  const found = new Set();
  for (const part of String(group || "").split(";")) {
    const key = part.trim().toLowerCase();
    if (GROUP_CATEGORY[key]) found.add(GROUP_CATEGORY[key]);
  }
  return found.size ? Array.from(found) : ["general"];
}

function qualityFromName(name) {
  const m = String(name).match(/\((\d{3,4}p)\)/i);
  return m ? m[1] : null;
}

function cleanName(name) {
  return String(name)
    .replace(/\s*\[Geo-blocked\]\s*/i, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CATEGORY_NETWORKS = new Set([
  "religious",
  "local",
  "news",
  "general",
  "entertainment",
  "sports",
  "movies",
  "kids",
  "undefined",
]);

const NETWORK_ALIASES = {
  "cbs entertainment": "CBS",
  "cbs news and stations": "CBS",
  "cbs news": "CBS",
  "cable news network": "CNN",
  fox: "Fox",
  "yta tv/outside tv": "Outside TV",
};

const NAME_NETWORKS = [
  [/^ABC\b/i, "ABC"],
  [/^NBC\b/i, "NBC"],
  [/^CBS\b/i, "CBS"],
  [/^FOX\b/i, "Fox"],
  [/^PBS\b/i, "PBS"],
  [/^CW\b/i, "The CW"],
  [/^3ABN\b/i, "3ABN"],
  [/^TVS\b/i, "TVS"],
  [/^30A\b/i, "30A"],
  [/^CNN\b/i, "CNN"],
  [/^Pluto\b/i, "Pluto TV"],
  [/^Bloomberg\b/i, "Bloomberg"],
  [/^Newsmax\b/i, "Newsmax"],
  [/^Telemundo\b/i, "Telemundo"],
  [/^Univision\b/i, "Univision"],
  [/^TBN\b/i, "TBN"],
  [/^Daystar\b/i, "Daystar"],
  [/^CBN\b/i, "CBN"],
  [/^ABN\b/i, "ABN"],
  [/^Alkarma\b/i, "Alkarma"],
  [/^Maxcine\b/i, "Maxcine"],
  [/^Midpen\b/i, "Midpen"],
  [/^RVTV\b/i, "RVTV"],
  [/^BX\b/i, "BX"],
  [/^AWE\b/i, "AWE"],
  [/^MBC\b/i, "MBC"],
  [/^Olelo\b/i, "Olelo"],
  [/^Botflix\b/i, "Botflix"],
  [/^FilmRise\b/i, "FilmRise"],
  [/^AMC\b/i, "AMC"],
  [/^QVC\b/i, "QVC"],
  [/^HSN\b/i, "HSN"],
  [/^EWTN\b/i, "EWTN"],
  [/^NTD\b/i, "NTD"],
  [/^Revry\b/i, "Revry"],
  [/^AKC\b/i, "AKC"],
];

function normalizeNetwork(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  const key = raw.toLowerCase();
  if (CATEGORY_NETWORKS.has(key)) return null;
  return NETWORK_ALIASES[key] || raw;
}

function networkFromName(name) {
  for (const [pattern, network] of NAME_NETWORKS) {
    if (pattern.test(name)) return network;
  }
  return null;
}

function feedFor(tvgId, feedsByChannel) {
  const bare = String(tvgId || "").split("@")[0];
  const feedId = String(tvgId || "").split("@")[1] || "";
  const rows = feedsByChannel.get(bare) || [];
  return (
    rows.find((feed) => feedId && feed.id === feedId) ||
    rows.find((feed) => feed.is_main) ||
    rows[0] ||
    null
  );
}

function stateFromFeed(feed, cities) {
  if (!feed) return null;
  const found = new Set();
  for (const area of feed.broadcast_area || []) {
    if (area.startsWith("ct/")) {
      const city = cities.get(area.slice(3));
      const subdivision = city && city.subdivision;
      if (subdivision && subdivision.startsWith("US-")) found.add(subdivision.slice(3));
    } else if (area.startsWith("s/US-")) {
      found.add(area.slice(5));
    }
  }
  if (found.size === 1) return Array.from(found)[0];
  return null;
}

/** Replace playlist group labels with real networks and local US states. */
function enrichChannel(row, lookups) {
  const tvgId = row._tvgId || String(row.channelId || "").replace(/^us:/, "");
  const bare = tvgId.split("@")[0];
  const meta = lookups.channels.get(bare);
  const fromDb = normalizeNetwork(meta && meta.network);
  const fromName = networkFromName(row.name);
  row.network = fromDb || fromName || null;
  const feed = feedFor(tvgId, lookups.feeds);
  row.state = stateFromFeed(feed, lookups.cities);
  // The source lists Lake Havasu City, Arizona as Arkansas.
  if (row.state === "AR" && /lake havasu/i.test(row.name)) row.state = "AZ";
  return row;
}

async function loadChannelLookups() {
  const [channelsBuf, feedsBuf, citiesBuf] = await Promise.all([
    fetchBuffer(CHANNELS_DB_URL),
    fetchBuffer(FEEDS_DB_URL),
    fetchBuffer(CITIES_DB_URL),
  ]);
  const channels = new Map();
  for (const channel of JSON.parse(channelsBuf.toString("utf8"))) {
    channels.set(channel.id, channel);
  }
  const feeds = new Map();
  for (const feed of JSON.parse(feedsBuf.toString("utf8"))) {
    if (!feeds.has(feed.channel)) feeds.set(feed.channel, []);
    feeds.get(feed.channel).push(feed);
  }
  const cities = new Map();
  for (const city of JSON.parse(citiesBuf.toString("utf8"))) {
    cities.set(city.code, city);
  }
  return { channels, feeds, cities };
}

function parsePlaylist(text) {
  const lines = text.split(/\r?\n/);
  const rows = [];
  const slugs = new Set();
  const seenUrls = new Set();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith("#EXTINF")) continue;
    const streamUrl = (lines[i + 1] || "").trim();
    if (!streamUrl.startsWith("https://")) continue;

    let host = "";
    try {
      host = new URL(streamUrl).hostname.toLowerCase();
    } catch {
      continue;
    }
    if (PROXY_HOSTS.has(host)) continue;
    if (seenUrls.has(streamUrl)) continue;
    seenUrls.add(streamUrl);

    const group = attr(line, "group-title");
    if (/\badult\b|\bxxx\b/i.test(group) || /\badult\b|\bxxx\b/i.test(line)) continue;

    const rawName = line.includes(",") ? line.slice(line.lastIndexOf(",") + 1).trim() : "Channel";
    const name = cleanName(rawName) || "Channel";
    const tvgId = attr(line, "tvg-id");
    const logo = attr(line, "tvg-logo");
    const geoBlocked = /\[geo-blocked\]/i.test(rawName);

    rows.push({
      slug: uniqueSlug(name, slugs),
      channelId: tvgId ? `us:${tvgId}` : `us:${slugify(name)}`,
      name,
      network: null,
      categories: categoriesFromGroup(group),
      website: null,
      logoUrl: logo.startsWith("http") ? logo : null,
      streamUrl,
      streamQuality: qualityFromName(rawName),
      state: null,
      feed: null,
      label: geoBlocked ? "US only" : null,
      hasGuide: false,
      _tvgId: tvgId,
    });
  }

  rows.sort((a, b) => a.name.localeCompare(b.name));
  return rows;
}

function decodeXml(text) {
  return String(text)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&");
}

function parseXmltvTime(raw) {
  const m = String(raw).match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{4})?/);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, tz] = m;
  let offset = "+00:00";
  if (tz) offset = `${tz.slice(0, 3)}:${tz.slice(3)}`;
  const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${offset}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function tagText(body, tag) {
  const m = body.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decodeXml(m[1].trim()) : null;
}

function parseAllProgrammes(xml, now = new Date()) {
  const windowStart = now.getTime() - GUIDE_PAST_MS;
  const windowEnd = now.getTime() + GUIDE_FUTURE_MS;
  const byChannel = new Map();
  const re =
    /<programme\s+start="([^"]+)"\s+stop="([^"]+)"\s+channel="([^"]+)"[^>]*>([\s\S]*?)<\/programme>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const start = parseXmltvTime(m[1]);
    const stop = parseXmltvTime(m[2]);
    if (!start || !stop) continue;
    if (stop.getTime() < windowStart || start.getTime() > windowEnd) continue;
    const epgId = m[3];
    const body = m[4];
    const programme = {
      start: start.toISOString(),
      stop: stop.toISOString(),
      title: tagText(body, "title") || "Untitled",
      subtitle: tagText(body, "sub-title"),
      description: tagText(body, "desc"),
      category: tagText(body, "category"),
    };
    if (!byChannel.has(epgId)) byChannel.set(epgId, []);
    byChannel.get(epgId).push(programme);
  }
  for (const list of byChannel.values()) {
    list.sort((a, b) => a.start.localeCompare(b.start));
  }
  return byChannel;
}

function guideIds(tvgId) {
  if (!tvgId) return [];
  const ids = [tvgId];
  const bare = tvgId.replace(/@.*$/, "");
  if (bare && bare !== tvgId) ids.push(bare);
  return ids;
}

function normalizeGuideName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/\s*\(\d{3,4}p\)\s*/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function firstPlaylistUri(text, baseUrl) {
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      return new URL(trimmed, baseUrl).href;
    }
  }
  return null;
}

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

async function fetchText(url) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: { "User-Agent": BROWSER_UA, Accept: "*/*" },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) return null;
  const text = await res.text();
  return { url: res.url || url, text };
}

/** Keep streams that return a playlist and a first media segment from this network. */
async function streamLoads(streamUrl) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const master = await fetchText(streamUrl);
      if (!master || !master.text.startsWith("#EXTM3U")) {
        if (attempt < 2) continue;
        return false;
      }
      let next = firstPlaylistUri(master.text, master.url);
      if (!next) return false;
      if (/m3u8/i.test(next)) {
        const variant = await fetchText(next);
        if (!variant || !variant.text.startsWith("#EXTM3U")) {
          if (attempt < 2) continue;
          return false;
        }
        next = firstPlaylistUri(variant.text, variant.url);
        if (!next) return false;
      }
      const segment = await fetch(next, {
        redirect: "follow",
        headers: { "User-Agent": BROWSER_UA, Accept: "*/*" },
        signal: AbortSignal.timeout(10000),
      });
      if (!segment.ok || !segment.body) {
        if (attempt < 2) continue;
        return false;
      }
      const reader = segment.body.getReader();
      const first = await reader.read();
      await reader.cancel();
      if (first.value && first.value.length) return true;
    } catch {
      if (attempt === 2) return false;
    }
  }
  return false;
}

async function keepReachableStreams(rows) {
  const kept = [];
  let index = 0;
  let checked = 0;
  const workers = Array.from({ length: 4 }, async () => {
    while (index < rows.length) {
      const current = index++;
      const row = rows[current];
      if (await streamLoads(row.streamUrl)) kept.push(row);
      checked++;
      if (checked % 100 === 0) console.log(`Checked ${checked}/${rows.length}`);
    }
  });
  await Promise.all(workers);

  const keptUrls = new Set(kept.map((row) => row.streamUrl));
  const failed = rows.filter((row) => !keptUrls.has(row.streamUrl));
  console.log(`Rechecking ${failed.length} streams that failed the first pass…`);
  for (const row of failed) {
    if (await streamLoads(row.streamUrl)) kept.push(row);
  }

  for (const row of kept) {
    if (row.label === "US only") row.label = null;
  }
  kept.sort((a, b) => a.name.localeCompare(b.name));
  return kept;
}

function parseGuideNames(xml) {
  const byName = new Map();
  const re =
    /<channel id="([^"]+)">[\s\S]*?<display-name>([^<]*)<\/display-name>/gi;
  let m;
  while ((m = re.exec(xml))) {
    const key = normalizeGuideName(decodeXml(m[2]));
    if (key && !byName.has(key)) byName.set(key, m[1]);
  }
  return byName;
}

async function main() {
  const root = path.join(__dirname, "..");
  const outPath = path.join(root, "channels-us.json");
  const publicPath = path.join(root, "public", "channels-us.json");
  const epgDir = path.join(root, "public", "epg");

  console.log("Fetching US TV playlist…");
  const playlist = (await fetchBuffer(PLAYLIST_URL)).toString("utf8");
  const parsed = parsePlaylist(playlist);
  console.log(`Built ${parsed.length} direct HTTPS channels`);
  console.log("Checking which streams load from this network…");
  const rows = await keepReachableStreams(parsed);
  console.log(`Kept ${rows.length} reachable channels`);

  console.log("Adding USA networks and states…");
  const lookups = await loadChannelLookups();
  for (const row of rows) enrichChannel(row, lookups);

  console.log("Fetching US programme guide…");
  let guides = new Map();
  let guideNames = new Map();
  try {
    const gz = await fetchBuffer(GUIDE_URL);
    const xml = zlib.gunzipSync(gz).toString("utf8");
    guides = parseAllProgrammes(xml);
    guideNames = parseGuideNames(xml);
    console.log(`Guide channels with rows: ${guides.size}`);
  } catch (err) {
    console.warn("US guide unavailable:", err.message);
  }

  fs.mkdirSync(epgDir, { recursive: true });
  const now = new Date().toISOString();
  let written = 0;
  for (const row of rows) {
    let programmes = [];
    let epgId = row._tvgId;
    for (const id of guideIds(row._tvgId)) {
      programmes = guides.get(id) || [];
      if (programmes.length) {
        epgId = id;
        break;
      }
    }
    if (!programmes.length) {
      const named = guideNames.get(normalizeGuideName(row.name));
      if (named) {
        programmes = guides.get(named) || [];
        if (programmes.length) epgId = named;
      }
    }
    if (!programmes.length) continue;
    fs.writeFileSync(
      path.join(epgDir, `${row.slug}.json`),
      JSON.stringify(
        {
          slug: row.slug,
          epgId,
          region: "us",
          updatedAt: now,
          programmes,
        },
        null,
        2
      ) + "\n"
    );
    row.hasGuide = true;
    written++;
  }
  const keptSlugs = new Set(rows.map((row) => row.slug));
  for (const file of fs.readdirSync(epgDir)) {
    if (!file.startsWith("us-") || !file.endsWith(".json")) continue;
    if (!keptSlugs.has(file.slice(0, -".json".length))) {
      fs.unlinkSync(path.join(epgDir, file));
    }
  }
  console.log(`Wrote ${written} US guides`);

  const payload = rows.map(({ _tvgId, ...rest }) => rest);
  const json = JSON.stringify(payload, null, 2) + "\n";
  fs.writeFileSync(outPath, json);
  fs.writeFileSync(publicPath, json);
  console.log(`Wrote ${payload.length} channels to ${outPath}`);
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { parsePlaylist, streamLoads, enrichChannel, loadChannelLookups };
