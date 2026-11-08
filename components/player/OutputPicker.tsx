"use client";

import { useEffect, useRef, useState } from "react";
import { Airplay, Check, Laptop, Speaker } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AIRPLAY_PREFIX,
  DEFAULT_OUTPUT,
  usePlayer,
} from "@/lib/player-context";

/** "Play on" menu in the player bar: this Mac, extra local devices, AirPlay speakers. */
export function OutputPicker() {
  const {
    media,
    outputs,
    outputId,
    airplayAvailable,
    airplaySpeakers,
    outputSelectionSupported,
    selectOutput,
    refreshOutputs,
  } = usePlayer();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!outputSelectionSupported && !airplayAvailable) return null;

  const isTv = media?.kind === "tv";
  const airplayId = outputId.startsWith(AIRPLAY_PREFIX)
    ? outputId.slice(AIRPLAY_PREFIX.length)
    : null;
  // TV video always plays on this Mac.
  const activeSpeaker = !isTv && airplayId ? airplaySpeakers.find((s) => s.id === airplayId) : null;
  const onAirplay = !isTv && airplayId !== null;

  const currentLabel = onAirplay
    ? activeSpeaker?.name ?? "AirPlay"
    : outputs.find((o) => o.id === outputId)?.label ?? "This Mac";

  const pick = (id: string) => {
    setOpen(false);
    selectOutput(id);
  };

  const item =
    "flex w-full items-center gap-2.5 rounded-buttons px-3 py-2 text-left text-[13px] font-normal text-mist outline-none transition-colors hover:bg-white/[0.05] hover:text-paper focus-visible:bg-white/[0.05] disabled:pointer-events-none disabled:opacity-40";

  const localSelected = (id: string) => !onAirplay && outputId === id;

  return (
    <div ref={wrapRef} className="relative flex items-center">
      <Button
        size={onAirplay ? "sm" : "icon"}
        variant="ghost"
        onClick={() => {
          if (!open) refreshOutputs();
          setOpen((v) => !v);
        }}
        aria-label={`Playing on ${currentLabel}. Choose speaker`}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Playing on ${currentLabel}`}
        className={onAirplay ? "text-acid-lime hover:text-acid-lime" : undefined}
      >
        {onAirplay ? (
          <>
            <Airplay className="h-4 w-4" />
            <span className="hidden max-w-[9rem] truncate sm:inline">{currentLabel}</span>
          </>
        ) : (
          <Speaker className="h-4 w-4" />
        )}
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute bottom-full right-0 mb-2 w-64 max-w-[calc(100vw-2rem)] rounded-cards border border-graphite bg-carbon p-1 shadow-subtle"
        >
          <p className="px-3 pb-1 pt-2 text-[11px] font-medium uppercase tracking-wide text-fog">
            Play on
          </p>
          <OutputItem
            className={item}
            icon={<Laptop className="h-4 w-4 shrink-0" />}
            label="This Mac"
            selected={localSelected(DEFAULT_OUTPUT)}
            onClick={() => pick(DEFAULT_OUTPUT)}
          />
          {outputSelectionSupported &&
            outputs.map((o) => (
              <OutputItem
                key={o.id}
                className={item}
                icon={<Speaker className="h-4 w-4 shrink-0" />}
                label={o.label}
                selected={localSelected(o.id)}
                onClick={() => pick(o.id)}
              />
            ))}
          {airplayAvailable && (
            <>
              <div className="my-1 border-t border-graphite" />
              <p className="px-3 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wide text-fog">
                AirPlay{isTv ? " · radio only" : ""}
              </p>
              {airplaySpeakers.length === 0 ? (
                <p className="px-3 py-2 text-[13px] text-fog">Looking for speakers…</p>
              ) : (
                airplaySpeakers.map((s) => (
                  <OutputItem
                    key={s.id}
                    className={item}
                    icon={<Airplay className="h-4 w-4 shrink-0" />}
                    label={s.name}
                    detail={s.model}
                    selected={!isTv && airplayId === s.id}
                    disabled={isTv}
                    onClick={() => pick(AIRPLAY_PREFIX + s.id)}
                  />
                ))
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function OutputItem({
  label,
  detail,
  icon,
  selected,
  disabled,
  onClick,
  className,
}: {
  label: string;
  detail?: string;
  icon: React.ReactNode;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  className: string;
}) {
  return (
    <button
      type="button"
      role="menuitemradio"
      aria-checked={selected}
      className={className}
      onClick={onClick}
      disabled={disabled}
    >
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {detail && <span className="block truncate text-[11px] text-fog">{detail}</span>}
      </span>
      {selected && <Check className="h-4 w-4 shrink-0 text-acid-lime" />}
    </button>
  );
}
