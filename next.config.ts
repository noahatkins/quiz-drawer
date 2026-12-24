import type {NextConfig} from "next";

const nextConfig: NextConfig = {
  // Loads its PDF worker from disk, so it can't be bundled.
  serverExternalPackages: ["pdf-parse"],
};

export default nextConfig;
