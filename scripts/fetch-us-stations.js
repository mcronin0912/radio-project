#!/usr/bin/env node
/**
 * Fetches working United States radio stations from Radio Browser
 * and writes stations-us.json for the USA catalog.
 *
 * Usage: node scripts/fetch-us-stations.js
 */

const https = require("https");
const fs = require("fs");
const path = require("path");

const API_BASE = "https://de1.api.radio-browser.info";
const USER_AGENT = "CommunityRadioHub/1.0";

const US_STATES = {
  alabama: "AL",
  alaska: "AK",
  arizona: "AZ",
  arkansas: "AR",
  california: "CA",
  colorado: "CO",
  connecticut: "CT",
  delaware: "DE",
  "district of columbia": "DC",
  florida: "FL",
  georgia: "GA",
  hawaii: "HI",
  idaho: "ID",
  illinois: "IL",
  indiana: "IN",
  iowa: "IA",
  kansas: "KS",
  kentucky: "KY",
  louisiana: "LA",
  maine: "ME",
  maryland: "MD",
  massachusetts: "MA",
  michigan: "MI",
  minnesota: "MN",
  mississippi: "MS",
  missouri: "MO",
  montana: "MT",
  nebraska: "NE",
  nevada: "NV",
  "new hampshire": "NH",
  "new jersey": "NJ",
  "new mexico": "NM",
  "new york": "NY",
  "north carolina": "NC",
  "north dakota": "ND",
  ohio: "OH",
  oklahoma: "OK",
  oregon: "OR",
  pennsylvania: "PA",
  "rhode island": "RI",
  "south carolina": "SC",
  "south dakota": "SD",
  tennessee: "TN",
  texas: "TX",
  utah: "UT",
  vermont: "VT",
  virginia: "VA",
  washington: "WA",
  "west virginia": "WV",
  wisconsin: "WI",
  wyoming: "WY",
};

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": USER_AGENT } }, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error("Invalid JSON: " + data.slice(0, 200)));
        }
      });
    });
    req.on("error", reject);
    req.setTimeout(30000, () => {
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
      .slice(0, 72) || "station"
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

function extractCallsign(name) {
  const clean = name.replace(/^[=\s]+|[=\s]+$/g, "").trim();
  const m =
    clean.match(/^([KWN][A-Z]{2,4})\b/i) ||
    clean.match(/^([0-9][A-Z]{2,4}|[A-Z]{2,5})[\s.]/i) ||
    clean.match(/^([0-9][A-Z]{2,4}|[A-Z]{2,5})$/i);
  if (m && m[1]) return m[1].toUpperCase();
  const words = clean.split(/\s+/);
  const first = words[0] && words[0].replace(/[^0-9A-Za-z]/g, "");
  if (first && /^[0-9A-Z]{2,6}$/i.test(first)) return first.toUpperCase();
  return clean.slice(0, 20) || "Radio";
}

function stateCode(apiStation) {
  const iso = String(apiStation.iso_3166_2 || "").toUpperCase();
  const isoMatch = iso.match(/^US-([A-Z]{2})$/);
  if (isoMatch) return isoMatch[1];
  const named = US_STATES[String(apiStation.state || "").trim().toLowerCase()];
  return named || "";
}

function transform(apiStation, slugSet) {
  const name = (apiStation.name || "").trim() || "Unknown";
  const tags = (apiStation.tags || "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  return {
    slug: uniqueSlug(name, slugSet),
    callsign: extractCallsign(name),
    name,
    frequency: null,
    city: "",
    state: stateCode(apiStation),
    description: null,
    website: apiStation.homepage || null,
    streamUrl: apiStation.url_resolved || apiStation.url || null,
    streamFormat: apiStation.codec || null,
    streamBitrate: apiStation.bitrate || null,
    metadataTier: 0,
    metadataUrl: null,
    logoUrl: apiStation.favicon || null,
    genres: tags.length ? tags : ["music"],
    indigenous: false,
  };
}

async function fetchAllUsStations() {
  const all = [];
  let offset = 0;
  const limit = 500;

  while (true) {
    const url = `${API_BASE}/json/stations/search?countrycode=US&limit=${limit}&offset=${offset}`;
    const batch = await fetchJson(url);
    if (!batch || batch.length === 0) break;
    all.push(...batch);
    if (batch.length < limit) break;
    offset += limit;
    process.stderr.write(`  Fetched ${all.length} stations...\n`);
  }

  return all;
}

async function main() {
  const root = path.join(__dirname, "..");
  const outPath = path.join(root, "stations-us.json");
  const publicPath = path.join(root, "public", "stations-us.json");

  process.stderr.write("Fetching United States stations from Radio Browser API...\n");
  const raw = await fetchAllUsStations();
  process.stderr.write(`Total: ${raw.length} stations\n`);

  const working = raw.filter((s) => s.lastcheckok === 1 && (s.url_resolved || s.url));
  process.stderr.write(`Working streams (lastcheckok=1): ${working.length}\n`);

  // Same station often has MP3 and AAC entries. Keep one per name and state.
  const byKey = new Map();
  for (const s of working) {
    const base = (s.name || "")
      .trim()
      .replace(/\s*\((?:mp3|aac\+?|m4a|ogg)\)\s*$/i, "")
      .trim()
      .toLowerCase();
    const key = `${base}|${stateCode(s)}` || s.stationuuid || s.changeuuid;
    const existing = byKey.get(key);
    if (!existing || (s.bitrate || 0) > (existing.bitrate || 0)) {
      byKey.set(key, s);
    }
  }
  const deduped = Array.from(byKey.values());
  process.stderr.write(`After deduplication: ${deduped.length}\n`);

  const slugSet = new Set();
  const stations = deduped
    .map((s) => transform(s, slugSet))
    .sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));

  const json = JSON.stringify(stations, null, 2) + "\n";
  fs.writeFileSync(outPath, json, "utf8");
  fs.writeFileSync(publicPath, json, "utf8");
  process.stderr.write(`Wrote ${stations.length} stations to ${outPath}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
