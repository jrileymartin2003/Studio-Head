/** @type {import('next').NextConfig} */
const nextConfig = {
  // The typecheck runs separately (`npm run typecheck`); keeps `next build` fast and independent of the tests folder.
  typescript: { ignoreBuildErrors: false },
};
export default nextConfig;
