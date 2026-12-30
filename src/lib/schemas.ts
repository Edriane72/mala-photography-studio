import { z } from "astro/zod";

const BANNED = /example\.com|sister business|san josel|màla|bentro|amarant|lorem ipsum|\btodo\b|\btbd\b/i;
const text = (min = 2) => z.string().min(min).refine((v) => !BANNED.test(v), "Banned placeholder or legacy typo");
const slug = z.string().regex(/^[a-z0-9-]+$/);

export const story = z.object({
  title: text(3),
  category: z.enum(["weddings", "debuts", "christenings", "editorial"]),
  location: text(3),
  cover: z.string().regex(/^(weddings|debut|agot|intimate|christening|maria|birthday)\/[a-z0-9-]+$/),
  gallery: z.array(z.string().regex(/^(weddings|debut|agot|intimate|christening|maria|birthday)\/[a-z0-9-]+$/)).min(1),
  deliverables: z.array(text(2)).min(1).max(4),
  cameraSpec: text(5),
  featuredOrder: z.number().int().positive(),
});

export const film = z.object({
  title: text(3),
  kind: text(3),
  category: z.enum(["weddings", "sde", "debuts", "commercial", "travel", "drone", "music-video"]),
  aspectRatio: z.enum(["16:9", "9:16"]),
  placement: z.enum(["flagship", "reel", "sample"]),
  media: slug,
  credit: text(3).optional(),
  /** Full-length file name under PUBLIC_FULL_FILM_BASE, when hosted. */
  fullFile: z.string().regex(/^[A-Za-z0-9_-]+\.mp4$/),
  summary: text(15),
  strip: z.object({ brief: text(10), craft: text(10), payoff: text(10) }).optional(),
  order: z.number().int().positive(),
});

export const service = z.object({
  title: text(3),
  body: text(20),
  image: z.string().startsWith("/media/"),
  alt: text(5),
  sample: slug.optional(),
  occasion: z.enum(["wedding", "debut", "brand", "post"]),
  order: z.number().int().positive(),
});

export const testimonial = z.object({
  clientName: text(2),
  occasionLabel: text(4),
  quote: text(15),
  isSummary: z.boolean(),
  sourceChannel: z.enum(["facebook-review", "facebook-comment", "video-feedback"]),
  verifiedDate: z.string().regex(/^\d{4}-\d{2}$/),
  linkLabel: text(4),
  linkUrl: z.string().url().startsWith("https://"),
  order: z.number().int().positive(),
});

export const faq = z.object({ question: text(10), answer: text(30), order: z.number().int().positive() });
