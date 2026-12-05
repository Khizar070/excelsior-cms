import type { MetadataRoute } from "next";

// Private portal: no crawling at all (docs/06-security.md).
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
