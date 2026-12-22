"use client";
// Simplified Italy outline (Natural Earth based), equirectangular, lat 36.6–47.1, lng 6.6–18.5.
const K = 300 / (11.9 * 0.743);
export const W = 300;
export const H = 356;
const PATH = "M224.9 300.9L215.8 327.6L219.6 338.1L214.3 355.6L195.0 342.8L182.2 339.1L147.0 321.9L150.5 304.5L180.0 307.6L205.7 303.9L224.9 300.9ZM65.8 199.8L80.9 223.9L77.4 268.8L65.9 266.7L55.6 278.0L46.1 269.0L45.1 228.1L39.3 208.7L53.2 210.4L65.8 199.8ZM145.6 11.3L181.7 20.0L178.9 36.8L185.0 51.2L164.9 46.3L144.4 58.3L145.8 75.1L142.7 84.8L151.0 102.1L174.6 119.2L187.3 147.2L215.4 174.6L235.1 174.4L241.3 181.9L234.2 188.6L256.8 200.9L275.3 211.1L296.9 228.8L299.5 235.2L294.8 247.3L280.8 231.5L258.9 225.9L248.3 247.8L266.5 260.4L263.5 278.1L253.0 280.1L239.5 309.2L229.0 311.9L229.1 301.5L234.3 283.3L239.7 276.0L229.9 256.4L222.2 239.3L211.7 235.0L204.3 220.4L188.1 214.2L177.2 200.6L158.5 198.4L138.8 183.1L115.8 161.0L98.6 141.4L90.8 107.9L78.2 104.0L57.7 92.8L46.1 97.3L31.5 113.1L21.1 115.6L23.9 100.8L10.3 96.5L3.8 70.3L12.5 60.0L5.1 47.2L6.1 37.6L17.0 44.9L29.1 43.3L43.3 31.8L47.6 37.1L59.7 36.1L65.1 22.4L83.8 26.6L94.9 20.9L96.9 7.0L112.1 11.8L115.1 5.4L140.0 -0.5L145.6 11.3Z";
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
  return [(lng - 6.6) * 0.743 * K, (47.1 - lat) * K];
}
export function ItalyMap({ p, className }) {
  const [x, y] = project(coords(p));
  return (
    <svg className={className} viewBox={"0 0 " + W + " " + H} aria-hidden="true">
      <path d={PATH} fill="#F1EDE6" stroke="#D9D1C4" strokeWidth="1" strokeLinejoin="round" />
      <circle className="pulse" cx={x} cy={y} r="7" fill="#8E5636" />
      <circle cx={x} cy={y} r="5" fill="#8E5636" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}
