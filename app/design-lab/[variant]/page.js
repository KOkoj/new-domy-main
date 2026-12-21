import { notFound } from "next/navigation";
import { themes } from "../_lib/themes";
import { collection } from "../_lib/data";
import Nav from "../_components/Nav";
import Catalog from "../_components/Catalog";
export default async function Page({ params }) {
  const { variant } = await params;
  if (!themes.some(([id]) => id === variant)) notFound();
  const items = await collection();
  return (
    <>
      <Nav variant={variant} slug={items[0]?.slug} />
      <Catalog variant={variant} items={items} />
    </>
  );
}
