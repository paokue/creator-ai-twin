import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@twinme/shared", "@twinme/ai", "@twinme/jobs"],
  // Native modules (image badge and provenance) load from node_modules.
  serverExternalPackages: ["sharp", "@contentauth/c2pa-node"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
