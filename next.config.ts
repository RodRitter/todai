import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mammoth"],
  outputFileTracingIncludes: { "/*": ["./node_modules/pdfjs-dist/**/*", "./node_modules/mammoth/**/*", "./node_modules/@napi-rs/canvas/**/*"] },
  // Production builds check app code; `npm run typecheck` also checks Storybook.
  typescript: { tsconfigPath: "tsconfig.app.json" },
};
export default nextConfig;
