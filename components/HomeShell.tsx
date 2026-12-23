"use client";

import { Suspense } from "react";
import { HomePageClient } from "@/components/HomePageClient";
import { TvHomePageClient } from "@/components/channels/TvHomePageClient";
import { ProjectToggle } from "@/components/ProjectToggle";
import { CountryToggle } from "@/components/CountryToggle";
import { useProjectMode } from "@/lib/project-mode-context";
import { useCountry } from "@/lib/country-context";

interface HomeShellProps {
  states: string[];
  genres: string[];
}

export function HomeShell({ states, genres }: HomeShellProps) {
  const { mode, setMode } = useProjectMode();
  const { country, setCountry } = useCountry();
  const isTv = mode === "tv";
  const isUs = country === "US";

  return (
    <main className="mx-auto max-w-page px-4 pb-32 pt-6 sm:px-6 sm:py-8">
      <header className="mb-6 sm:mb-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-subheading tracking-[-0.012em] text-paper sm:text-heading-sm sm:tracking-[-0.022em]">
              {isTv ? "TV Project" : "Radio Project"}
            </h1>
            <p className="mt-2 max-w-xl text-[15px] font-normal leading-[1.6] tracking-[-0.011em] text-fog sm:text-[16px] sm:leading-[1.5]">
              {isTv
                ? isUs
                  ? "Watch American TV streams that are reachable from here"
                  : "Watch Australian free-to-air and community TV streams"
                : isUs
                  ? "Discover and listen to radio stations from the United States"
                  : "Discover and listen to Australian commercial and community radio stations"}
            </p>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto sm:shrink-0">
            <CountryToggle country={country} onCountryChange={setCountry} />
            <ProjectToggle
              mode={mode}
              onModeChange={setMode}
              className="min-w-0 flex-1 sm:flex-none"
            />
          </div>
        </div>
      </header>
      {isTv ? (
        <TvHomePageClient />
      ) : (
        <Suspense
          fallback={
            <div className="mb-4 h-10 animate-pulse rounded-md bg-white/[0.02]" />
          }
        >
          <HomePageClient states={states} genres={genres} />
        </Suspense>
      )}
    </main>
  );
}
