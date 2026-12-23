/**
 * Client-side filter logic for TV channels
 */

import type { ChannelRow } from "@/lib/channels";
import { formatChannelCategoryLabel } from "@/lib/channel-categories";
import type { CountryCode } from "@/lib/country";

const US_UNKNOWN_NETWORK = "Other";

export const US_STATE_LABEL: Record<string, string> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
  PR: "Puerto Rico",
  GU: "Guam",
  VI: "U.S. Virgin Islands",
};

export type { ChannelRow };

export function filterChannelsClient(
  channels: ChannelRow[],
  options: {
    search?: string;
    category?: string;
    network?: string;
    state?: string;
    country?: CountryCode;
  }
): ChannelRow[] {
  const usa = options.country === "US";
  let result = [...channels];

  if (options.category) {
    const cat = options.category.toLowerCase();
    result = result.filter((c) =>
      c.categories.some((g) => g.toLowerCase() === cat)
    );
  }

  if (options.network) {
    const net = options.network.toLowerCase();
    if (usa && net === US_UNKNOWN_NETWORK.toLowerCase()) {
      result = result.filter((c) => !c.network);
    } else if (!usa && net === "independent") {
      result = result.filter((c) => !c.network);
    } else {
      result = result.filter(
        (c) => (c.network ?? "").toLowerCase() === net
      );
    }
  }

  // Australian state filters keep national channels. USA state filters are local only.
  if (options.state) {
    result = result.filter((c) =>
      usa ? c.state === options.state : !c.state || c.state === options.state
    );
  }

  if (options.search?.trim()) {
    const term = options.search.trim().toLowerCase();
    result = result.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        (c.network ?? "").toLowerCase().includes(term) ||
        (c.state ?? "").toLowerCase().includes(term) ||
        (usa && (US_STATE_LABEL[c.state ?? ""] ?? "").toLowerCase().includes(term)) ||
        (c.label ?? "").toLowerCase().includes(term) ||
        c.categories.some((g) => g.toLowerCase().includes(term))
    );
  }

  return result.sort((a, b) => a.name.localeCompare(b.name));
}

export function formatCategoryLabel(value: string): string {
  return formatChannelCategoryLabel(value);
}

export function getFilterOptionsFromChannels(
  channels: ChannelRow[],
  country: CountryCode = "AU"
): {
  categories: string[];
  networks: string[];
  states: string[];
} {
  const categoryCounts: Record<string, number> = {};
  const networkCounts: Record<string, number> = {};
  const stateCounts: Record<string, number> = {};

  for (const c of channels) {
    for (const cat of c.categories) {
      const key = cat.trim().toLowerCase();
      if (key) categoryCounts[key] = (categoryCounts[key] || 0) + 1;
    }
    const unknown = country === "US" ? US_UNKNOWN_NETWORK : "Independent";
    const net = (c.network ?? unknown).trim();
    if (net) networkCounts[net] = (networkCounts[net] || 0) + 1;
    if (c.state) stateCounts[c.state] = (stateCounts[c.state] || 0) + 1;
  }

  const categoryOrder = [
    "news",
    "sports",
    "kids",
    "movies",
    "drama",
    "comedy",
    "lifestyle",
    "factual",
    "music",
    "shopping",
    "entertainment",
    "general",
  ];
  const categories = Object.keys(categoryCounts).sort(
    (a, b) =>
      (categoryOrder.indexOf(a) === -1 ? 99 : categoryOrder.indexOf(a)) -
        (categoryOrder.indexOf(b) === -1 ? 99 : categoryOrder.indexOf(b)) ||
      a.localeCompare(b)
  );

  const trailingNetwork = country === "US" ? US_UNKNOWN_NETWORK : "Independent";
  const networks = Object.entries(networkCounts)
    .sort((a, b) => {
      if (a[0] === trailingNetwork) return 1;
      if (b[0] === trailingNetwork) return -1;
      return b[1] - a[1] || a[0].localeCompare(b[0]);
    })
    .map(([n]) => n);

  const stateOrder = ["NSW", "VIC", "QLD", "SA", "WA", "TAS", "NT", "ACT"];
  const states =
    country === "US"
      ? Object.keys(stateCounts).sort((a, b) =>
          (US_STATE_LABEL[a] ?? a).localeCompare(US_STATE_LABEL[b] ?? b)
        )
      : Object.keys(stateCounts).sort(
          (a, b) =>
            (stateOrder.indexOf(a) === -1 ? 99 : stateOrder.indexOf(a)) -
              (stateOrder.indexOf(b) === -1 ? 99 : stateOrder.indexOf(b)) ||
            a.localeCompare(b)
        );

  return { categories, networks, states };
}
