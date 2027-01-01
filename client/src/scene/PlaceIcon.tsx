import type { Place } from "@blackjack/shared";

const artwork = {
  blackjack: (
    <>
      <rect x="11" y="5" width="15" height="22" rx="2.5" transform="rotate(13 18 16)" />
      <path d="M7 25 3 8Q3 6 5 5l9-2 2 2" />
      <path
        fill="currentColor"
        stroke="none"
        d="M19 11c0 1-5 3-5 6q.4 3 3.5 1l-1 2 3 .6-.3-2.2q3 2 3.3-1c.3-2-3-5-3.5-6.4"
      />
    </>
  ),
  roulette: (
    <>
      <circle cx="16" cy="16" r="13" />
      <circle cx="16" cy="16" r="9" />
      {Array.from({ length: 12 }, (_, i) => (
        <path d="M16 3v4" transform={"rotate(" + i * 30 + " 16 16)"} key={i} />
      ))}
      <circle cx="16" cy="16" r="2" />
      <path d="M12 12l2.5 2.5M20 12l-2.5 2.5M12 20l2.5-2.5M20 20l-2.5-2.5" />
    </>
  ),
  atm: (
    <>
      <path d="M7 15H4V5h24v10h-3M8 10h16M10 10v17h12V10" />
      <circle cx="16" cy="18" r="3" />
      <path d="M14 24h4" />
    </>
  ),
  shop: (
    <>
      <path d="M6 11h20l2 17H4zM11 14V9a5 5 0 0 1 10 0v5" />
      <path d="m16 16 3 4-3 4-3-4z" />
    </>
  ),
  bar: (
    <>
      <path d="M3 9h26L16 22zM16 22v6m-5 0h10M9 14h14M14 14 9 3H5" />
      <circle cx="23" cy="7" r="4" />
    </>
  ),
  sofa: (
    <>
      <path d="M6 14v-3q0-5 5-5h10q5 0 5 5v3M5 24v3m22-3v3M3 21v-5a3 3 0 0 1 6 0v2h14v-2a3 3 0 0 1 6 0v5q0 3-3 3H6q-3 0-3-3ZM16 7v11" />
    </>
  ),
  club: (
    <>
      <path d="M3 26V6h26v20h-6q-3-4 0-9-6-3-7-11-1 8-7 11 3 4 0 9zM3 17h6m14 0h6M3 6V3h26v3" />
      <path d="m16 15 2 4-2 4-2-4z" fill="currentColor" />
    </>
  ),
  slots: (
    <>
      <rect x="2" y="7" width="24" height="20" rx="3" />
      <path d="M26 20h3v-9M6 23h16" />
      <circle cx="29" cy="9" r="1.5" />
      {[5, 11, 17].map((x) => (
        <path key={x} d={"M" + x + " 13h4l-3 6"} />
      ))}
    </>
  ),
  party: (
    <>
      <path d="M8 4h16v6a8 8 0 1 1-16 0zM8 7H3q0 9 8 9M24 7h5q0 9-8 9M16 18v6m-5 0h10l2 4H9z" />
      <path d="m16 7 1 2 2 1-2 1-1 2-1-2-2-1 2-1z" fill="currentColor" />
    </>
  ),
  chess1: (
    <>
      <circle cx="16" cy="10" r="5" />
      <path d="M13 10h6M16 5v10M11 22c0-4 2-7 5-7s5 3 5 7M8 26h16M12 22l-2 4M20 22l2 4" />
    </>
  ),
  chess2: (
    <>
      <circle cx="16" cy="10" r="5" />
      <path d="M13 10h6M16 5v10M11 22c0-4 2-7 5-7s5 3 5 7M8 26h16M12 22l-2 4M20 22l2 4" />
    </>
  ),
};
export function PlaceIcon({ id }: { id: Exclude<Place, "blackjackVip" | "rouletteVip"> | "party" }) {
  return (
    <svg
      aria-hidden="true"
      width="27"
      height="27"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {artwork[id]}
    </svg>
  );
}
