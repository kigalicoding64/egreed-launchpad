/** Keep TanStack's serialized preview RPC intact when a redirect downgrades POST. */
export async function fetchPreviewRequest(
  url: string | URL | Request,
  init: RequestInit = {},
  transport: typeof fetch = globalThis.fetch,
): Promise<Response> {
  const response = await transport(url, init);
  if (init.method !== "POST" || response.status !== 405 || !response.redirected) {
    return response;
  }

  // Only replay after a confirmed method rejection: never retry a build that
  // could already have run, and never forward credentials to another origin.
  const original = new URL(url instanceof Request ? url.url : url, globalThis.location?.origin);
  const destination = new URL(response.url);
  if (destination.origin !== original.origin || destination.pathname !== original.pathname) {
    throw new Error(
      "The preview request was redirected away from its build endpoint. Open this project on the EGREED Deploy website and retry the preview.",
    );
  }

  // Browsers follow 301/302/303 as GET. Replay the original serialized body and
  // auth headers once at the canonical URL; do not loosen the server's method.
  return transport(destination.href, { ...init, redirect: "manual" });
}