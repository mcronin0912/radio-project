"use client";

import { cn } from "@/lib/utils";
import { COUNTRIES, type CountryCode } from "@/lib/country";
import { CountryFlag } from "@/components/CountryFlag";

interface CountryToggleProps {
  country: CountryCode;
  onCountryChange: (country: CountryCode) => void;
  className?: string;
}

/** Same segmented control as Radio/TV, with flags instead of country codes. */
export function CountryToggle({
  country,
  onCountryChange,
  className,
}: CountryToggleProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-0.5 rounded-full border border-graphite bg-carbon p-0.5 sm:w-auto",
        className
      )}
      role="tablist"
      aria-label="Country"
    >
      {COUNTRIES.map(({ id, name }) => {
        const active = country === id;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-label={name}
            title={name}
            onClick={() => onCountryChange(id)}
            className={cn(
              "inline-flex min-h-11 items-center justify-center rounded-full px-3 transition-colors [-webkit-tap-highlight-color:transparent] sm:min-h-9 sm:px-3.5",
              active ? "bg-paper" : "hover:bg-white/[0.04]"
            )}
          >
            <CountryFlag
              country={id}
              className={cn(
                "h-[18px] w-8 rounded-[2px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22)]",
                active ? "opacity-100" : "opacity-80"
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
