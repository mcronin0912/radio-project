"use client";

import { useCallback, useEffect, useState } from "react";
import { StationDetailModal } from "@/components/stations/StationDetailModal";
import { StationFilters } from "@/components/stations/StationFilters";
import { StationGrid } from "@/components/stations/StationGrid";
import {
  filterStationsClient,
  getFilterOptionsFromStations,
  type StationRow,
} from "@/lib/filter-stations-client";
import type { Station } from "@/lib/stations";
import { useFavourites } from "@/lib/favourites-context";
import { useCountry } from "@/lib/country-context";
import { stationCatalogPath } from "@/lib/country";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function isValidImageUrl(url: unknown): url is string {
  if (typeof url !== "string" || !url || url === "null") return false;
  return url.startsWith("http://") || url.startsWith("https://") || url.startsWith("/");
}

function toStation(row: StationRow): Station {
  return {
    id: row.slug,
    slug: row.slug,
    callsign: row.callsign,
    name: row.name,
    frequency: row.frequency ?? null,
    city: row.city ?? "",
    state: row.state ?? "",
    description: null,
    website: row.website ?? null,
    streamUrl: row.streamUrl ?? null,
    streamFormat: row.streamFormat ?? null,
    streamBitrate: row.streamBitrate ?? null,
    metadataTier: 0,
    metadataUrl: null,
    logoUrl: isValidImageUrl(row.logoUrl) ? row.logoUrl : null,
    genres: row.genres ?? [],
    indigenous: row.indigenous ?? false,
  };
}

export interface FilterState {
  search: string;
  state: string;
  genre: string;
  favouritesOnly: boolean;
}

interface HomePageClientProps {
  states: string[];
  genres: string[];
}

export function HomePageClient({ states, genres }: HomePageClientProps) {
  const { favourites, ready: favouritesReady } = useFavourites();
  const { country } = useCountry();
  const [stations, setStations] = useState<Station[]>([]);
  const [loading, setLoading] = useState(true);
  const [allStations, setAllStations] = useState<StationRow[] | null>(null);
  const [selectedStationSlug, setSelectedStationSlug] = useState<string | null>(null);
  const [favouritesDefaultCountry, setFavouritesDefaultCountry] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>({
    search: "",
    state: "",
    genre: "",
    favouritesOnly: true,
  });

  // Favourites load after first paint. Default to Favourites only when this
  // country's catalog actually contains a saved station.
  if (favouritesReady && allStations && favouritesDefaultCountry !== country) {
    setFavouritesDefaultCountry(country);
    const hasCatalogFavourite = allStations.some((row) => favourites.has(row.slug));
    setFilters((prev) => ({
      ...prev,
      favouritesOnly: hasCatalogFavourite,
    }));
  }

  useEffect(() => {
    let cancelled = false;
    setAllStations(null);
    setLoading(true);
    setSelectedStationSlug(null);
    setFilters((prev) => ({
      ...prev,
      search: "",
      state: "",
      genre: "",
    }));
    fetch(`${BASE}${stationCatalogPath(country)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled) setAllStations(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!cancelled) setAllStations([]);
      });
    return () => {
      cancelled = true;
    };
  }, [country]);

  const fetchStations = useCallback(() => {
    if (!allStations || favouritesDefaultCountry !== country) {
      setLoading(true);
      return;
    }
    setLoading(false);
    let filtered = filterStationsClient(allStations, {
      search: filters.search || undefined,
      state: filters.state || undefined,
      genre: filters.genre || undefined,
    });
    if (filters.favouritesOnly) {
      filtered = filtered.filter((r) => favourites.has(r.slug));
    }
    setStations(filtered.map((r) => toStation(r)));
  }, [allStations, filters, favourites, favouritesDefaultCountry, country]);

  useEffect(() => {
    fetchStations();
  }, [fetchStations]);

  const filterOptions = allStations
    ? getFilterOptionsFromStations(allStations, country)
    : {
        states,
        genres,
        locationGroups: [] as { group: string; options: { value: string; count: number }[] }[],
        genreGroups: [] as { group: string; options: { value: string; count: number }[] }[],
      };

  const modalStation =
    selectedStationSlug && allStations
      ? (() => {
          const row = allStations.find((r) => r.slug === selectedStationSlug);
          return row ? toStation(row) : null;
        })()
      : null;

  const openStation = useCallback((slug: string) => {
    setSelectedStationSlug(slug);
  }, []);

  const closeStation = useCallback(() => {
    setSelectedStationSlug(null);
  }, []);

  return (
    <>
      {modalStation && (
        <StationDetailModal station={modalStation} onClose={closeStation} />
      )}
      <StationFilters
        locationGroups={filterOptions.locationGroups}
        genreGroups={filterOptions.genreGroups}
        states={filterOptions.states}
        genres={filterOptions.genres}
        filters={filters}
        onFiltersChange={setFilters}
        hasFavourites={
          favouritesDefaultCountry !== country ||
          (allStations ?? []).some((row) => favourites.has(row.slug))
        }
        country={country}
        className="mb-6"
      />
      {loading ? (
        <div className="rounded-cards border border-dashed border-graphite bg-carbon/40 p-12 text-center text-[13px] font-normal text-fog">
          Loading stations...
        </div>
      ) : (
        <StationGrid
          stations={stations}
          onStationSelect={openStation}
          emptyMessage={
            filters.favouritesOnly
              ? "No favourite stations match these filters. Heart a station to save it, or turn off Favourites."
              : undefined
          }
        />
      )}
    </>
  );
}
