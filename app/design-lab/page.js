import Link from "next/link";
import { ArrowUpRight, PanelsTopLeft, LayoutGrid } from "lucide-react";
import Nav from "./_components/Nav";
import Landscape from "./_components/Landscape";
import { themes } from "./_lib/themes";
import { collection } from "./_lib/data";

export default async function Index() {
  const homes = await collection();
  return (
    <>
      <Nav />
      <main id="lab-main" className="wrap">
        <div className="intro">
          <div>
            <h1>Design lab</h1>
            <p>Čtyři varianty karet a detailu nemovitosti pro Domy v Itálii.</p>
          </div>
          <Landscape />
        </div>
        {!homes.length && (
          <p role="status">
            Nabídky se nepodařilo načíst. Zkuste to prosím později.
          </p>
        )}
        <div className="cards">
          {themes.map(([id, name, display, body, idea, colors], i) => {
            const url = "/design-lab/" + id;
            const home = homes[i] || homes[0];
            if (!home) return null;
            return (
              <article className={"sample " + id} key={id}>
                <Link href={url} className="photo">
                  <img alt={home.title} src={home.images[0]} />
                </Link>
                <div className="copy">
                  <h2>
                    <span>{id.toUpperCase()}</span>
                    {name}
                  </h2>
                  <p>{idea}</p>
                  <div className="swatches">
                    {[4, 2, 3, 5, 0, 1].map((n) => (
                      <i
                        key={n}
                        title={colors[n]}
                        style={{ background: colors[n] }}
                      />
                    ))}
                  </div>
                  <div className="fonts">
                    <b>Aa</b>
                    {display} + {body}
                  </div>
                  <div className="actions">
                    <Link href={url}>
                      <LayoutGrid size={16} />
                      Karty
                      <ArrowUpRight size={16} />
                    </Link>
                    <Link href={url + "/" + home.slug}>
                      <PanelsTopLeft size={16} />
                      Detail nemovitosti
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <section className="audit">
          <h2>Co dnes překáží?</h2>
          <p>
            Žluté, červené a zelené štítky odvádějí pozornost od domu. Velké
            písmo láme údaje na kartách a mezi tlačítky různých barev se ztrácí
            to nejdůležitější – možnost probrat koupi přímo s Lucií a Lucou.
          </p>
        </section>
      </main>
    </>
  );
}
