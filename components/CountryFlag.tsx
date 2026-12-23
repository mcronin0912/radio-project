import type { CountryCode } from "@/lib/country";

interface CountryFlagProps {
  country: CountryCode;
  className?: string;
}

/** Small national flags for the country switch. Decorative; the button carries the name. */
export function CountryFlag({ country, className }: CountryFlagProps) {
  if (country === "AU") {
    return (
      <svg
        viewBox="0 0 60 30"
        className={className}
        aria-hidden="true"
        focusable="false"
      >
        <rect width="60" height="30" fill="#012169" />
        <path d="M0 0h30v15H0z" fill="#012169" />
        <path d="M0 0 30 15M30 0 0 15" stroke="#fff" strokeWidth="3" />
        <path d="M0 0 30 15M30 0 0 15" stroke="#C8102E" strokeWidth="1.4" />
        <path d="M15 0v15M0 7.5h30" stroke="#fff" strokeWidth="5" />
        <path d="M15 0v15M0 7.5h30" stroke="#C8102E" strokeWidth="3" />
        <polygon
          fill="#fff"
          points="15,17.2 16.1,20.4 19.5,20.4 16.8,22.4 17.8,25.6 15,23.6 12.2,25.6 13.2,22.4 10.5,20.4 13.9,20.4"
        />
        <polygon fill="#fff" points="45,6.2 45.7,8.2 47.8,8.2 46.1,9.4 46.7,11.4 45,10.2 43.3,11.4 43.9,9.4 42.2,8.2 44.3,8.2" />
        <polygon fill="#fff" points="51.2,12.4 51.7,13.8 53.2,13.8 52,14.7 52.5,16.1 51.2,15.2 49.9,16.1 50.4,14.7 49.2,13.8 50.7,13.8" />
        <polygon fill="#fff" points="45,18.6 45.6,20.3 47.4,20.3 46,21.4 46.5,23.1 45,22 43.5,23.1 44,21.4 42.6,20.3 44.4,20.3" />
        <polygon fill="#fff" points="38.6,12.2 39.1,13.6 40.6,13.6 39.4,14.5 39.9,15.9 38.6,15 37.3,15.9 37.8,14.5 36.6,13.6 38.1,13.6" />
        <polygon fill="#fff" points="48.4,22.8 48.7,23.7 49.7,23.7 48.9,24.3 49.2,25.2 48.4,24.6 47.6,25.2 47.9,24.3 47.1,23.7 48.1,23.7" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 60 30"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <rect width="60" height="30" fill="#fff" />
      {[0, 2, 4, 6, 8, 10, 12].map((stripe) => (
        <rect
          key={stripe}
          y={(stripe * 30) / 13}
          width="60"
          height={30 / 13}
          fill="#B22234"
        />
      ))}
      <rect width="24" height={(30 / 13) * 7} fill="#3C3B6E" />
      {[
        [3.2, 2.2],
        [8, 2.2],
        [12.8, 2.2],
        [17.6, 2.2],
        [5.6, 4.6],
        [10.4, 4.6],
        [15.2, 4.6],
        [20, 4.6],
        [3.2, 7],
        [8, 7],
        [12.8, 7],
        [17.6, 7],
        [5.6, 9.4],
        [10.4, 9.4],
        [15.2, 9.4],
        [20, 9.4],
        [3.2, 11.8],
        [8, 11.8],
        [12.8, 11.8],
        [17.6, 11.8],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="0.85" fill="#fff" />
      ))}
    </svg>
  );
}
