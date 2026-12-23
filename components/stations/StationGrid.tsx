"use client";

import { useEffect, useState } from "react";
import { StationCard } from "./StationCard";
import { Button } from "@/components/ui/button";
import type { Station } from "@/lib/stations";

const PAGE_SIZE = 60;

interface StationGridProps {
  stations: Station[];
  onStationSelect?: (slug: string) => void;
  emptyMessage?: string;
}

export function StationGrid({
  stations,
  onStationSelect,
  emptyMessage,
}: StationGridProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [stations]);

  if (stations.length === 0) {
    return (
      <div className="rounded-cards border border-dashed border-graphite bg-carbon/40 p-12 text-center text-[13px] font-normal text-fog">
        {emptyMessage ??
          "No stations found. Try adjusting your search or filters."}
      </div>
    );
  }

  const visible = stations.slice(0, visibleCount);
  const remaining = stations.length - visible.length;

  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((station) => (
          <StationCard
            key={station.id}
            station={station}
            onStationSelect={onStationSelect}
          />
        ))}
      </div>
      {stations.length > PAGE_SIZE && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-[13px] font-normal text-fog">
            Showing {visible.length} of {stations.length} stations
          </p>
          {remaining > 0 && (
            <Button
              type="button"
              variant="outline"
              onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
            >
              Show more stations
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
