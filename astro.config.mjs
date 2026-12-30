// @ts-check
import { defineConfig } from "astro/config";
import preact from "@astrojs/preact";
import tailwindcss from "@tailwindcss/vite";

const site =
  process.env.PUBLIC_SITE_URL ||
  process.env.CF_PAGES_URL ||
  process.env.URL ||
  "https://mala-photography-studio.pages.dev";

export default defineConfig({
  site,
  base: process.env.PUBLIC_BASE_PATH || "/",
  output: "static",
  compressHTML: true, // keep spaces between inline elements, as before the upgrade

  integrations: [preact()],
  vite: { plugins: [tailwindcss()] },
  devToolbar: { enabled: false },
});
