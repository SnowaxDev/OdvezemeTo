import { defineCollection } from "astro:content";
import { file } from "astro/loaders";
import { z } from "astro/zod";

/** Časté otázky: okruhy s otázkami. Odpovědi jsou HTML (česká typografie, &nbsp; po předložkách). */
const faq = defineCollection({
  loader: file("src/content/faq.json"),
  schema: z.object({
    order: z.number(),
    eyebrow: z.string(),
    title: z.string(),
    intro: z.string().optional(),
    items: z.array(z.object({ q: z.string(), a: z.string(), open: z.boolean().optional() })).min(1),
  }),
});

export const collections = { faq };
