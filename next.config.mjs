/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [],
  },
  experimental: {
    serverComponentsExternalPackages: [
      "@react-pdf/renderer",
      "geotiff",
      "pngjs",
      "bcryptjs",
    ],
  },
};

export default nextConfig;
