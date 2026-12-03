import { getCollection } from "astro:content";

const strip = (html: string) =>
  html.replace(/<\/(p|li|div)>\s*/g, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

export async function getFaqGroups() {
  return (await getCollection("faq")).sort((a, b) => a.data.order - b.data.order);
}

/** FAQPage JSON-LD z obsahu kolekce. */
export function faqSchema(groups: Awaited<ReturnType<typeof getFaqGroups>>) {
  return {
    "@type": "FAQPage",
    mainEntity: groups.flatMap((g) =>
      g.data.items.map((i) => ({ "@type": "Question", name: strip(i.q), acceptedAnswer: { "@type": "Answer", text: strip(i.a) } })),
    ),
  };
}
