// Closed allowlists for everything that can arrive through the address bar.
import * as z from "zod/v4-mini";

export const OCCASIONS = ["wedding", "debut", "brand", "post"] as const;
export const CATEGORIES = ["all", "weddings", "debuts", "christenings", "editorial"] as const;
export const STORY_SLUGS = [
  "mariot-wedding", "agot-wedding", "intimate-wedding", "adventure-pre-nup", "christening-day", "cielo-xviii", "maria-xxxv", "park-afternoon", "birthday-wish", "debut-portraits",
] as const;

export type Occasion = (typeof OCCASIONS)[number];
export type Category = (typeof CATEGORIES)[number];

const pick = <T extends readonly [string, ...string[]]>(allowed: T, value: unknown): T[number] | null => {
  const result = z.safeParse(z.enum(allowed), value);
  return result.success ? (result.data as T[number]) : null;
};

export function readParams(search: string) {
  const q = new URLSearchParams(search);
  return {
    occasion: pick(OCCASIONS, q.get("occasion")),
    category: pick(CATEGORIES, q.get("category")),
    story: pick(STORY_SLUGS, q.get("story")),
  };
}
