"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  COUNTRY_STORAGE_KEY,
  isCountryCode,
  type CountryCode,
} from "@/lib/country";

type CountryContextValue = {
  country: CountryCode;
  setCountry: (country: CountryCode) => void;
};

const CountryContext = createContext<CountryContextValue | null>(null);

export function CountryProvider({ children }: { children: React.ReactNode }) {
  const [country, setCountryState] = useState<CountryCode>("AU");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(COUNTRY_STORAGE_KEY);
      if (isCountryCode(raw)) setCountryState(raw);
    } catch {
      /* ignore */
    }
  }, []);

  const setCountry = useCallback((next: CountryCode) => {
    setCountryState(next);
    try {
      localStorage.setItem(COUNTRY_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(() => ({ country, setCountry }), [country, setCountry]);

  return (
    <CountryContext.Provider value={value}>{children}</CountryContext.Provider>
  );
}

export function useCountry(): CountryContextValue {
  const ctx = useContext(CountryContext);
  if (!ctx) {
    throw new Error("useCountry must be used within CountryProvider");
  }
  return ctx;
}
