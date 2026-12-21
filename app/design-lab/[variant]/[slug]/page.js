import { notFound } from "next/navigation";
import { themes } from "../../_lib/themes";
import { collection, property } from "../../_lib/data";
import Nav from "../../_components/Nav";
import Catalog from "../../_components/Catalog";
export default async function Page({ params }) {
  const { variant, slug } = await params;
  if (!themes.some(([id]) => id === variant)) notFound();
  const [home, items] = await Promise.all([property(slug), collection()]);
  if (!home?.images.length) notFound();
  const related = items
    .filter((p) => p.slug !== home.slug)
    .sort(
      (a, b) =>
        Number(b.region === home.region) - Number(a.region === home.region),
    )
    .slice(0, 3);
  return (
    <>
      <Nav variant={variant} slug={slug} detail />
      <Catalog key={slug} variant={variant} items={related} home={home} />
    </>
  );
}
