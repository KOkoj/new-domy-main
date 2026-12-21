import { useState, useRef } from "react";
import { ChevronLeft, ChevronRight, X, Images } from "lucide-react";
export default function Gallery({ p, variant }) {
  const [index, set] = useState(0);
  const dialog = useRef(null);
  const total = p.images.length;
  function move(n) {
    set((i) => (i + total + n) % total);
  }
  function open(i) {
    set(i);
    dialog.current.showModal();
  }
  const count = variant === "v2" ? 1 : variant === "v1" ? 3 : 5;
  return (
    <div className="gallery">
      <div className="mosaic" data-size={Math.min(count, total)}>
        {p.images.slice(0, count).map((src, i) => (
          <button key={i} onClick={() => open(i)}>
            <img alt={p.title + " – fotografie " + (i + 1)} src={src} />
          </button>
        ))}
        <button className="all" onClick={() => open(0)}>
          <Images size={17} />
          Všechny fotky ({total})
        </button>
      </div>
      {variant === "v2" && (
        <div className="strip">
          {p.images.map((src, i) => (
            <button key={i} onClick={() => open(i)}>
              <img loading="lazy" alt={"Fotografie " + (i + 1)} src={src} />
            </button>
          ))}
        </div>
      )}
      <dialog
        ref={dialog}
        aria-label="Fotogalerie"
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") move(-1);
          if (e.key === "ArrowRight") move(1);
        }}
      >
        <button aria-label="Zavřít" onClick={() => dialog.current.close()}>
          <X />
        </button>
        <button aria-label="Předchozí" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <img src={p.images[index]} alt={p.title} />
        <button aria-label="Další" onClick={() => move(1)}>
          <ChevronRight />
        </button>
        <span aria-live="polite">
          {index + 1} / {total}
        </span>
      </dialog>
    </div>
  );
}
