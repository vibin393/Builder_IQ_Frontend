import type { MetadataRoute } from "next";

/** GLB-11: installable web app (Add to Home Screen) for field crews on phones. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BuilderIQ",
    short_name: "BuilderIQ",
    description: "Homebuilder platform — lead to warranty on one record.",
    id: "/",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f3f6fa",
    theme_color: "#00274c",
    categories: ["business", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Messages", url: "/messages" },
      { name: "Notifications", url: "/notifications" },
      { name: "My home", url: "/my-home" },
    ],
  };
}
