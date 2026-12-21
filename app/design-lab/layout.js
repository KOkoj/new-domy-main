import {
  Cormorant_Garamond,
  Plus_Jakarta_Sans,
  Instrument_Serif,
  Inter,
  Sora,
  Manrope,
  Fraunces,
  DM_Sans,
} from "next/font/google";
import "./design-lab.css";
const a = Cormorant_Garamond({
  weight: ["500", "600"],
  subsets: ["latin", "latin-ext"],
  variable: "--cg",
});
const b = Plus_Jakarta_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--jakarta",
});
const c = Instrument_Serif({
  weight: "400",
  subsets: ["latin", "latin-ext"],
  variable: "--instrument",
});
const d = Inter({ subsets: ["latin", "latin-ext"], variable: "--inter" });
const e = Fraunces({ subsets: ["latin", "latin-ext"], variable: "--fraunces" });
const f = DM_Sans({ subsets: ["latin", "latin-ext"], variable: "--dm" });
const sora = Sora({
  weight: ["600", "700"],
  subsets: ["latin", "latin-ext"],
  variable: "--lab-sora",
});
const manrope = Manrope({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "latin-ext"],
  variable: "--lab-manrope",
});
export const metadata = {
  title: "Design lab | Domy v Itálii",
  robots: { index: false, follow: false },
};
export default function Layout({ children }) {
  return (
    <div
      lang="cs"
      className={
        "lab " + [a, b, c, d, e, f, sora, manrope].map((font) => font.variable).join(" ")
      }
    >
      {children}
    </div>
  );
}
