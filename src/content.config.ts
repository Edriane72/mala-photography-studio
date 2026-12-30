import { defineCollection } from "astro:content";
import { file } from "astro/loaders";
import * as s from "./lib/schemas";

const json = (name: string) => file(`src/content/${name}.json`);

export const collections = {
  stories: defineCollection({ loader: json("stories"), schema: s.story }),
  films: defineCollection({ loader: json("films"), schema: s.film }),
  services: defineCollection({ loader: json("services"), schema: s.service }),
  testimonials: defineCollection({ loader: json("testimonials"), schema: s.testimonial }),
  faqs: defineCollection({ loader: json("faqs"), schema: s.faq }),
};
