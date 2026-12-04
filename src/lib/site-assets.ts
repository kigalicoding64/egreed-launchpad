/** Only browser-deliverable files are exposed; never repository secrets or source maps. */
export function assetContentType(path: string): string | null {
  if (path.length > 1024 || path.includes("\\") || path.split("/").some((part) => part === ".." || part.startsWith("."))) return null;
  const types: Record<string, string> = {
    css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8",
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", svg: "image/svg+xml", ico: "image/x-icon",
    woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", wasm: "application/wasm", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", pdf: "application/pdf",
  };
  return types[path.split(".").pop()?.toLowerCase() ?? ""] ?? null;
}

export function rewriteAssetReferences(content: string, base: string): string {
  // Root-relative compiled bundle references must not hit the platform's own assets.
  return content.replace(/(["'`(])\/(assets\/|_next\/static\/|fonts\/|images\/)/g, `$1${base}$2`);
}

export function rewriteCssUrls(css: string, stylesheet: string, base: string): string {
  return css.replace(/url\(\s*(["']?)([^)'"\s]+)\1\s*\)/gi, (match, _quote: string, href: string) => {
    if (/^(?:[a-z]+:|\/\/|#)/i.test(href)) return match;
    const url = new URL(href, new URL(stylesheet, base));
    return `url("${url.href}")`;
  });
}