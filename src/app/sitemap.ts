import type { MetadataRoute } from "next";

import { site } from "@/content/site";
import { toolPath, tools } from "@/content/tools";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return [
    { url: site.url, lastModified, changeFrequency: "monthly", priority: 1 },
    ...tools.map((tool) => ({
      url: `${site.url}${toolPath(tool)}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
