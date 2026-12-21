import Link from "next/link";
import { LayoutGrid } from "lucide-react";
import { themes } from "../_lib/themes";
export default function Nav({ variant, slug, detail }) {
  return (
    <header className={variant === "v2b" ? variant : undefined}>
      <a className="skip" href="#lab-main">
        Přejít na obsah
      </a>
      <div className="wrap">
        <Link className="brand" href="/design-lab">
          <svg
            width="35"
            height="38"
            viewBox="0 0 36 40"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M2 37V18a16 16 0 0132 0v19H2ZM7 37V18a11 11 0 0122 0v19M7 29q9-8 22-4M7 31q9-1 16 6M13 37q6-7 16-8" />
            <circle cx="18" cy="17" r="3" fill="currentColor" />
          </svg>
          Domy v Itálii
        </Link>
        <nav aria-label="Design lab">
          <Link href="/design-lab" aria-current={!variant ? "page" : undefined}>
            <LayoutGrid size={16} />
            Přehled
          </Link>
          {themes.map(([id, name]) => (
            <Link
              key={id}
              href={"/design-lab/" + id}
              aria-current={variant === id ? "page" : undefined}
            >
              {id.toUpperCase()}
              <span> · {name}</span>
            </Link>
          ))}
        </nav>
        {variant && slug && (
          <div className="segment">
            <Link
              aria-current={!detail ? "page" : undefined}
              href={"/design-lab/" + variant}
            >
              Karty
            </Link>
            <Link
              aria-current={detail ? "page" : undefined}
              href={"/design-lab/" + variant + "/" + slug}
            >
              Detail
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
