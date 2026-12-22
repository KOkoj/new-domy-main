"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Heart,
  ChevronLeft,
  ChevronRight,
  MapPin,
  ArrowLeft,
} from "lucide-react";
import Gallery from "./Gallery";
import Advisor from "./Advisor";
import { ItalyMap, project, coords as coordsOf } from "./ItalyMap";

const sorts = {
  Nejnovější: (a, b) => b.date.localeCompare(a.date),
  "Cena od nejnižší": (a, b) => a.price - b.price,
  "Cena od nejvyšší": (a, b) => b.price - a.price,
  Plocha: (a, b) => b.area - a.area,
};
function Select({ label, options, change, filter }) {
  return (
    <select aria-label={label} onChange={(e) => change(e.target.value)}>
      {filter && <option value="">{label}</option>}
      {options.map((value) => (
        <option key={value}>{value}</option>
      ))}
    </select>
  );
}
function Place({ p }) {
  return (
    <div className="place">
      <MapPin size={16} />
      {[p.city, p.region, p.sea && p.sea + " m od moře"]
        .filter(Boolean)
        .join(" · ")}
    </div>
  );
}
function Save({ saved, set }) {
  return (
    <button
      className="save"
      aria-label="Uložit"
      aria-pressed={saved}
      onClick={() => set(!saved)}
    >
      <Heart size={21} fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
function price(p, cz) {
  return p.price
    ? (cz ? "≈ " : "") +
        (p.price * (cz ? 25 : 1)).toLocaleString("cs-CZ") +
        (cz ? " Kč" : " €")
    : "Cena na dotaz";
}
function count(n, one, few, many) {
  return n && n + " " + (n === 1 ? one : n < 5 ? few : many);
}
function PhotoStrip({ p, href, scroller, index, setIndex }) {
  const frame = useRef(null);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function syncIndex() {
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const strip = scroller.current;
      if (!strip?.clientWidth) return;
      const active = Math.round(strip.scrollLeft / strip.clientWidth);
      setIndex(Math.max(0, Math.min(active, p.images.length - 1)));
    });
  }

  const count = Math.min(5, p.images.length);
  const start = Math.max(0, Math.min(index - 2, p.images.length - count));
  return (
    <>
      <Link
        className="photo-strip"
        href={href}
        aria-label={p.title}
        ref={scroller}
        onScroll={syncIndex}
      >
        {p.images.map((src, i) => (
          <span key={i}>
            <img alt="" loading={i === 0 ? "eager" : "lazy"} src={src} />
          </span>
        ))}
      </Link>
      {count > 1 && (
        <span className="photo-dots" aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={start + i === index ? "active" : ""} />
          ))}
        </span>
      )}
    </>
  );
}

function Card({ p, variant, layout, cz, save }) {
  const [index, set] = useState(0);
  const total = p.images.length;
  const href = "/design-lab/" + variant + "/" + p.slug;
  const scroller = useRef(null);
  const [flipped, setFlipped] = useState(false);
  const card = useRef(null);
  useEffect(() => {
    if (!flipped) return;
    const key = (e) => e.key === "Escape" && setFlipped(false);
    const out = (e) => card.current && !card.current.contains(e.target) && setFlipped(false);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", out);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", out);
    };
  }, [flipped]);
  const flip = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setFlipped((f) => !f);
  };
  const [mx, my] = variant === "v2b" ? project(coordsOf(p)) : [0, 0];

  function move(step) {
    const next = (index + step + total) % total;
    const strip = scroller.current;
    if (strip) {
      strip.scrollTo({ left: next * strip.clientWidth, behavior: "smooth" });
    } else {
      set(next);
    }
  }

  return (
    <article
      ref={card}
      className={"listing" + (variant === "v2b" ? " flippable" + (flipped ? " flipped" : "") : "")}
    >
      <div className="photo">
        {variant === "v2b" ? (
          <PhotoStrip {...{ p, href, scroller, index }} setIndex={set} />
        ) : (
          <img alt="" loading="lazy" src={p.images[index]} />
        )}
        {(layout === "v1" || variant === "v2b") && p.tag && (
          <span className="tag" data-tag={p.tag}>{p.tag}</span>
        )}
        {layout === "v2" && total > 1 && (
          <>
            <button
              aria-label="Předchozí fotka"
              onClick={() => move(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Další fotka"
              onClick={() => move(1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
        {layout === "v3" && (
          <span className="reveal">Prohlédnout nabídku</span>
        )}
      </div>
      <div className="info">
        <div className="row">
          <Place p={p} />
          {save(p)}
        </div>
        <h3 title={p.title}>
          <Link href={href}>{p.title}</Link>
        </h3>
        <strong>{price(p, cz)}</strong>
        <div className="spec">
          {[
            p.area + " m²",
            count(p.beds, "ložnice", "ložnice", "ložnic"),
            count(p.baths, "koupelna", "koupelny", "koupelen"),
          ]
            .filter(Boolean)
            .join("  ·  ")}
        </div>
      </div>
      {variant === "v2b" && (
        <>
          <button
            type="button"
            className="peel"
            aria-label="Zobrazit na mapě"
            tabIndex={flipped ? -1 : 0}
            onClick={flip}
            style={{ "--mx": mx + "px", "--my": my + "px" }}
          >
            <span className="peel-map">
              <ItalyMap p={p} />
            </span>
            <span className="peel-flap" />
          </button>
          <div className="back" aria-hidden={!flipped}>
            <ItalyMap p={p} className="back-map" />
            <div className="back-text">
              <span>
                <strong>{p.city}</strong>
                <span>{p.region}</span>
              </span>
              <button
                type="button"
                aria-label="Zpět"
                tabIndex={flipped ? 0 : -1}
                onClick={flip}
              >
                <ArrowLeft size={18} />
              </button>
            </div>
          </div>
        </>
      )}
    </article>
  );
}
function Breakdown({ p }) {
  const specs = [
    ["Typ", p.type],
    ["Plocha", p.area && p.area + " m²"],
    ["Pokoje", p.rooms],
    ["Ložnice", p.beds],
    ["Koupelny", p.baths],
    ["Pozemek", p.land && p.land + " m²"],
    ["Parkovací místa", p.parking],
  ];
  const [lat, lon] = p.coordinates || [];
  const query =
    lat && lon
      ? lat + "," + lon
      : [p.city, p.region, "Italia"].filter(Boolean).join(", ");
  return (
    <div>
      <h2>O nemovitosti</h2>
      <dl>
        {specs
          .filter(([, v]) => v)
          .map(([label, v]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <p className="story">{p.description}</p>
      {!!p.features.length && (
        <>
          <h2>Vybavení a přednosti</h2>
          <ul>
            {p.features.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </>
      )}
      <h2>Lokalita</h2>
      <Place p={p} />
      <iframe
        title="Mapa lokality"
        loading="lazy"
        src={
          "https://maps.google.com/maps?hl=cs&q=" +
          encodeURIComponent(query) +
          "&z=12&output=embed"
        }
      />
    </div>
  );
}
export default function Catalog({ variant, items, home }) {
  const layout = variant === "v2b" ? "v2" : variant;
  const [cz, currency] = useState(false);
  const [region, setRegion] = useState("");
  const [type, setType] = useState("");
  const [favorites, setFavorites] = useState({});
  function save(p) {
    return (
      <Save
        saved={!!favorites[p.slug]}
        set={(value) =>
          setFavorites((previous) => ({ ...previous, [p.slug]: value }))
        }
      />
    );
  }
  const [sort, setSort] = useState("Nejnovější");
  const options = (key) =>
    [...new Set(items.map((p) => p[key]).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, "cs"),
    );
  const shown = home
    ? items
    : items
        .filter(
          (p) => (!region || p.region === region) && (!type || p.type === type),
        )
        .sort(sorts[sort]);
  const toggle = (
    <div className="segment" title="1 EUR ≈ 25 Kč">
      {["EUR", "CZK"].map((unit, i) => (
        <button
          key={unit}
          aria-pressed={cz === !!i}
          onClick={() => currency(!!i)}
        >
          {unit}
        </button>
      ))}
    </div>
  );
  const summary = home && (
    <div className="row summary">
      <strong>{price(home, cz)}</strong>
      {toggle}
      {save(home)}
    </div>
  );
  return (
    <main id="lab-main" className={"catalog " + variant}>
      <div className="wrap">
        {home ? (
          <>
            <Link className="back" href={"/design-lab/" + variant}>
              <ArrowLeft size={17} />
              Všechny nemovitosti
            </Link>
            <div className="heading">
              <div>
                <h1>{home.title}</h1>
                <Place p={home} />
              </div>
              {layout !== "v2" && summary}
            </div>
            <Gallery p={home} variant={layout} />
            <div className="detail">
              <Breakdown p={home} />
              <aside>
                {layout === "v2" && summary}
                <Advisor />
              </aside>
            </div>
            <h2>Další nemovitosti</h2>
          </>
        ) : (
          <>
            <h1>
              {
                {
                  v1: "Nemovitosti v Itálii",
                  v2: "Přehled nemovitostí",
                  v3: "Domov v Itálii",
                }[layout]
              }
            </h1>
            <div className="filters">
              <Select
                label="Všechny regiony"
                filter
                options={options("region")}
                change={setRegion}
              />
              <Select
                label="Všechny typy"
                filter
                options={options("type")}
                change={setType}
              />
              <Select
                label="Řazení"
                options={Object.keys(sorts)}
                change={setSort}
              />
              {toggle}
            </div>
          </>
        )}
        {!shown.length && (
          <p role="status">
            Takovou nabídku teď nemáme. Zkuste jiný region nebo typ.
          </p>
        )}
        <div className="cards">
          {shown.map((p) => (
            <Card save={save} key={p.slug} {...{ p, variant, layout, cz }} />
          ))}
        </div>
      </div>
    </main>
  );
}
