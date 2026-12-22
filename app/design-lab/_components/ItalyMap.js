"use client";
import { ITALY, NEIGHBOURS } from "./italyLand";

// italyLand.js: Natural Earth 10m admin-0, framed to the 260 × 187.2 peel box so that
// all of Italy fits in the revealed corner. 10.2 units per degree of latitude,
// longitude scaled by cos(42°) so Italy keeps its proportions.
const W = 260;
const H = 187.2;
const K = 10.2;
const KX = K * Math.cos((42 * Math.PI) / 180);
const REGIONS = [
  [/lomb/i, 45.6, 9.8], [/piem/i, 45.1, 7.9], [/aost/i, 45.74, 7.4], [/lig/i, 44.3, 8.9],
  [/ven|benát/i, 45.6, 11.9], [/furl|friul/i, 46.1, 13.1], [/trent|tyrol/i, 46.4, 11.2],
  [/emil/i, 44.5, 11.0], [/tosk|tosc/i, 43.4, 11.0], [/umbr/i, 42.9, 12.5], [/marc|mark/i, 43.3, 13.2],
  [/laz/i, 41.9, 12.7], [/abru/i, 42.2, 13.9], [/moli/i, 41.6, 14.6], [/kamp|camp/i, 40.9, 14.8],
  [/pugl|apul/i, 41.0, 16.6], [/basil/i, 40.5, 16.1], [/kal|calab/i, 39.0, 16.4],
  [/sic/i, 37.5, 14.2], [/sard/i, 40.1, 9.0],
];
const CITIES = {
  trasaghis: [46.28, 13.07], massarosa: [43.87, 10.34], capannori: [43.84, 10.57],
  pietrasanta: [43.96, 10.23], barga: [44.07, 10.48], "san gimignano": [43.47, 11.04],
  gallicano: [44.06, 10.44], ricadi: [38.62, 15.87], zambrone: [38.7, 15.99],
  vieste: [41.88, 16.18], levanto: [44.17, 9.61], "brezzo di bedero": [46.01, 8.72],
};
export function coords(p) {
  const town = CITIES[(p.city || "").toLowerCase().trim()];
  if (town && !(p.loc && isFinite(p.loc.lat))) return town;
  const l = p.loc;
  if (l && isFinite(l.lat) && isFinite(l.lng) && l.lat > 36 && l.lat < 48) return [l.lat, l.lng];
  const hit = REGIONS.find(([re]) => re.test(p.region || ""));
  return hit ? [hit[1], hit[2]] : [42.5, 12.5];
}
// Position in the peel box, in percent.
export function project([lat, lng]) {
  return [
    ((251 - (18.52 - lng) * KX) / W) * 100,
    ((179.2 - (lat - 36.65) * K) / H) * 100,
  ];
}
// Keeps the town name inside the revealed triangle: beside the marker near the
// fold (north-west) and near the card edge (south-east), below it elsewhere.
function labelSide([, lng]) {
  return lng < 10 ? "right" : lng > 14 ? "left" : "below";
}
// The land is inlined once per page and reused by every card. Do not turn it into a CSS
// background: the separate asset request returns 404 on Vercel previews.
export function ItalyLand() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <symbol id="italy-land" viewBox="0 0 260 187.2" preserveAspectRatio="none">
        <path
          fill="#BFC2BC"
          stroke="#BFC2BC"
          strokeWidth=".4"
          strokeLinejoin="round"
          fillRule="evenodd"
          d={NEIGHBOURS}
        />
        <path fill="#F1E1C6" fillRule="evenodd" d={ITALY} />
      </symbol>
    </svg>
  );
}
export function ItalyMap({ p }) {
  const at = coords(p);
  const [x, y] = project(at);
  return (
    <span
      className="peel-map"
      style={{ "--mx": x.toFixed(1) + "%", "--my": y.toFixed(1) + "%" }}
    >
      <span className="peel-land">
        <svg aria-hidden="true">
          <use href="#italy-land" width="100%" height="100%" />
        </svg>
        <span className="peel-marker" />
        <span className={"peel-town " + labelSide(at)}>{p.city || p.region}</span>
      </span>
    </span>
  );
}
