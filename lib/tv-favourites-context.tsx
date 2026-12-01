"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const STORAGE_KEY = "community-tv-favourites";

type TvFavouritesContextValue = {
  favourites: ReadonlySet<string>;
  /** False until saved favourites have been read from storage. */
  ready: boolean;
  toggleFavourite: (slug: string) => void;
  isFavourite: (slug: string) => boolean;
};

const TvFavouritesContext = createContext<TvFavouritesContextValue | null>(
  null
);

function readLocal(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is string => typeof x === "string" && x.length > 0
    );
  } catch {
    return [];
  }
}

function writeLocal(slugs: string[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(slugs));
  } catch {
    /* ignore */
  }
}

async function persist(slugs: string[]) {
  writeLocal(slugs);
  if (typeof window !== "undefined" && window.radioDesktop?.setTvFavourites) {
    try {
      await window.radioDesktop.setTvFavourites(slugs);
    } catch {
      /* ignore */
    }
  }
}

export function TvFavouritesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [favourites, setFavourites] = useState<Set<string>>(
    () => new Set()
  );
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      let slugs = readLocal();

      if (window.radioDesktop?.getTvFavourites) {
        try {
          const desktopSlugs = await window.radioDesktop.getTvFavourites();
          if (Array.isArray(desktopSlugs) && desktopSlugs.length > 0) {
            slugs = desktopSlugs.filter(
              (x): x is string => typeof x === "string" && x.length > 0
            );
            writeLocal(slugs);
          } else if (slugs.length > 0 && window.radioDesktop.setTvFavourites) {
            // Migrate browser/localStorage into the desktop file store
            await window.radioDesktop.setTvFavourites(slugs);
          }
        } catch {
          /* keep local */
        }
      }

      if (!cancelled) {
        setFavourites(new Set(slugs));
        setReady(true);
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleFavourite = useCallback((slug: string) => {
    if (!slug) return;
    setFavourites((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      const list = Array.from(next);
      void persist(list);
      return next;
    });
  }, []);

  const isFavourite = useCallback(
    (slug: string) => favourites.has(slug),
    [favourites]
  );

  const value = useMemo<TvFavouritesContextValue>(
    () => ({ favourites, ready, toggleFavourite, isFavourite }),
    [favourites, ready, toggleFavourite, isFavourite]
  );

  return (
    <TvFavouritesContext.Provider value={value}>
      {children}
    </TvFavouritesContext.Provider>
  );
}

export function useTvFavourites(): TvFavouritesContextValue {
  const ctx = useContext(TvFavouritesContext);
  if (!ctx) {
    throw new Error("useTvFavourites must be used within TvFavouritesProvider");
  }
  return ctx;
}
