import { getListableProperties, getPropertyBySlug } from "@/lib/propertyApi";
import { transformPropertyListings } from "@/lib/propertyListing";
import { transformPropertyForClient } from "@/lib/propertyTransform";
import { getPropertyTypeLabel, getStatusLabel } from "@/lib/propertyDisplay";

const picks = [
  "brezzo-di-bedero",
  "vieste-zaffarano",
  "valpromaro",
  "piscina-san-gimignano",
  "vista-mare-zambrone",
  "avasinis",
  "levanto-mesco",
  "gallicano-verni",
  "pieve-compito",
  "panoramica-barga",
  "capo-vaticano",
  "solaio-pietrasanta",
];
function summary(p, raw) {
  const s = raw.specifications || {};
  return {
    slug: p.slug,
    title: p.title,
    region: p.region,
    city: raw.location?.city?.name?.cs || p.city,
    type: getPropertyTypeLabel(p.type, "cs"),
    price: p.price,
    images: p.images,
    area: p.area,
    beds: p.bedrooms,
    baths: p.bathrooms,
    date: p.createdAt,
    tag:
      getStatusLabel(p.status, "cs") ||
      (p.isNew ? "Novinka" : p.noAgency ? "Bez realitní kanceláře" : ""),
    sea: s.seaDistance,
    loc: p.location || null,
  };
}
export async function collection() {
  const raw = await getListableProperties(new URLSearchParams());
  const pool = transformPropertyListings(raw)
    .map((p, i) => summary(p, raw[i]))
    .filter(
      (p) =>
        p.slug &&
        p.images.length &&
        p.price &&
        p.area &&
        !["Prodáno", "Rezervováno"].includes(p.tag),
    );
  const chosen = new Set(
    picks.map((key) => pool.find((p) => p.slug.includes(key))).filter(Boolean),
  );
  return [...new Set([...chosen, ...pool])].slice(0, 12);
}
export async function property(slug) {
  const raw = await getPropertyBySlug(slug);
  if (!raw) return null;
  const p = transformPropertyForClient(raw);
  const [listing] = transformPropertyListings([raw]);
  const s = p.specifications || {};
  return {
    ...summary(listing, raw),
    images: p.images,
    description:
      p.description?.cs ||
      (typeof p.description === "string" ? p.description : ""),
    rooms: s.rooms,
    parking: s.parking,
    land: s.lotSize || s.landArea,
    coordinates: p.location?.coordinates ? listing.location : null,
    features: p.amenities.map((a) => a.name?.cs).filter(Boolean),
  };
}
