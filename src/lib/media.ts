import { photos, filmDurations, type PhotoId } from "../data/media-manifest";
import { url } from "./site";

export function photo(id: string) {
  const p = photos[id as PhotoId];
  if (!p) throw new Error(`Unknown photo: ${id}`);
  return { src: url(p.small), large: url(p.large), width: p.width, height: p.height, srcset: `${url(p.small)} ${p.smallWidth}w, ${url(p.large)} ${p.width}w` };
}

export const fullDuration = (media: string) => filmDurations[media as keyof typeof filmDurations];
