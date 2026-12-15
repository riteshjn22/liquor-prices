import type { MetadataRoute } from "next";
import { splitSiteName } from "@/lib/config";
import { getSiteBranding } from "@/lib/data";

/** App name for "Add to home screen", from the admin (Pages → Site name). */
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { name, tagline } = await getSiteBranding();
  return {
    name,
    // Home-screen label: the full name when it fits under the icon, otherwise its first word.
    short_name: name.length <= 15 ? name : splitSiteName(name)[0] || name,
    description: tagline,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f7f8fa",
    theme_color: "#0d2037",
    lang: "en-IN",
    categories: ["food", "lifestyle", "news"],
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/logo.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
