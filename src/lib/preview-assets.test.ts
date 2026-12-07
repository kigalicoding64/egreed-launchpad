import { test } from "node:test";
import { strict as assert } from "node:assert";
import { buildRepoPreview } from "./preview.server";
import { verifyAssetGrant } from "./site-assets.server";

const sha = "0123456789abcdef0123456789abcdef01234567";
const projectId = "bfc9264e-a6bd-4bd9-87e0-5fb5c000c656";

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: { "content-type": "application/json" } });
}

test("compiled repository pages inline CSS and pin scripts, images, and fonts to a signed revision", async () => {
  const originalFetch = globalThis.fetch;
  const files: Record<string, string> = {
    "dist/index.html": `<!doctype html><html><head><link rel="stylesheet" href="assets/app.css"></head><body><div id="root"></div><script type="module" src="/assets/app.js"></script></body></html>`,
    "dist/assets/app.css": `body{background:url("./bg.png")}@font-face{src:url(../fonts/site.woff2)}`,
  };
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.endsWith("/commits/egreed-build")) return json({ message: "Not found" }, 404);
    if (url.endsWith("/commits/main")) {
      return json({ sha, commit: { message: "Build production assets", author: { name: "Test Author", date: "2026-12-07T00:00:00Z" } } });
    }
    if (url.includes(`/git/trees/${sha}`)) {
      return json({ tree: [...Object.keys(files), "dist/assets/app.js", "dist/assets/bg.png", "dist/fonts/site.woff2"].map((path) => ({ path, type: "blob" })) });
    }
    const marker = `/${sha}/`;
    const path = url.includes(marker) ? decodeURIComponent(url.split(marker)[1] ?? "") : "";
    if (path in files) return new Response(files[path]);
    return new Response("Not found", { status: 404 });
  };

  try {
    const result = await buildRepoPreview({
      repositoryUrl: "https://github.com/example/site",
      repositoryName: "example/site",
      branch: "main",
      projectName: "Example Site",
      framework: "vite",
      env: {},
      assetDelivery: { projectId, origin: "https://deploy.example", secret: "test-signing-secret", permanent: true },
    });

    assert.equal(result.commitHash, sha);
    assert.equal(result.source, "static-entry");
    assert.doesNotMatch(result.html, /<link\b[^>]*stylesheet/i);
    assert.match(result.html, /<style>body\{background:url\("https:\/\/deploy\.example\/api\/public\/assets\//);
    assert.match(result.html, /\/assets\/bg\.png/);
    assert.match(result.html, /\/fonts\/site\.woff2/);

    const scriptUrl = result.html.match(/<script type="module" src="([^"]+)"/)?.[1];
    assert.ok(scriptUrl);
    const grantValue = scriptUrl.split("/api/public/assets/")[1]?.split("/")[0];
    assert.ok(grantValue);
    assert.deepEqual(await verifyAssetGrant(grantValue, "test-signing-secret"), {
      projectId,
      sha,
      root: "dist/",
      expires: 0,
    });
    assert.ok(scriptUrl.endsWith("/assets/app.js"));
  } finally {
    globalThis.fetch = originalFetch;
  }
});
