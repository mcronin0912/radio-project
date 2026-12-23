export type CountryCode = "AU" | "US";

export const COUNTRY_STORAGE_KEY = "community-country";

export const COUNTRIES: Array<{ id: CountryCode; name: string }> = [
  { id: "AU", name: "Australia" },
  { id: "US", name: "United States" },
];

export function isCountryCode(value: unknown): value is CountryCode {
  return value === "AU" || value === "US";
}

export function stationCatalogPath(country: CountryCode): string {
  return country === "US" ? "/stations-us.json" : "/stations-from-api.json";
}

export function channelCatalogPath(country: CountryCode): string {
  return country === "US" ? "/channels-us.json" : "/channels-from-api.json";
}
