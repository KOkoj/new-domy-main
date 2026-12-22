"use client";
// italy-map.svg: Natural Earth 10m admin-0, lon 1–22, lat 34–51.5, 30 px per degree
// of latitude, longitude scaled by cos(42°) so Italy keeps its proportions.
const K = 30;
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
export function project([lat, lng]) {
  return [(lng - 1) * KX, (51.5 - lat) * K];
}
export function ItalyMap({ p }) {
  const [x, y] = project(coords(p));
  return (
    <span
      className="peel-map"
      style={{ "--mx": x.toFixed(1) + "px", "--my": y.toFixed(1) + "px" }}
    >
      <span className="peel-marker" />
      <span className="peel-town">{p.city || p.region}</span>
    </span>
  );
}
