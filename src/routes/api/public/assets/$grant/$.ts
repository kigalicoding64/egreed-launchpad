import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/assets/$grant/$")({
  server: { handlers: {
    GET: async ({ request, params }) => {
      const { serveSiteAsset } = await import("@/lib/site-assets.server");
      return serveSiteAsset(request, params.grant, params._splat ?? "", process.env['EGREED_ASSET_SIGNING_KEY'] ?? "");
    },
  } },
});