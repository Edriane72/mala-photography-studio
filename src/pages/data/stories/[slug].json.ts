import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { photo } from "../../../lib/media";

export async function getStaticPaths() {
  return (await getCollection("stories")).map((story) => ({ params: { slug: story.id }, props: { story } }));
}

export const GET: APIRoute = ({ props }) => {
  const s = props.story.data;
  return new Response(
    JSON.stringify({
      title: s.title,
      category: s.category,
      location: s.location,
      spec: s.cameraSpec,
      images: s.gallery.map((id, i) => {
        const p = photo(id);
        return { src: p.large, thumb: p.src, width: p.width, height: p.height, alt: `${s.title}, image ${i + 1} of ${s.gallery.length}` };
      }),
    }),
    { headers: { "Content-Type": "application/json" } },
  );
};
