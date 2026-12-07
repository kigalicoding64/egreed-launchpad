import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { assetContentType, rewriteAssetReferences, rewriteCssUrls } from "./site-assets";
import { assetBase, verifyAssetGrant } from "./site-assets.server";

const grant = {
  projectId: "bfc9264e-a6bd-4bd9-87e0-5fb5c000c656",
  sha: "0123456789abcdef0123456789abcdef01234567",
  root: "dist/",
  expires: Date.now() + 60_000,
};

describe("site asset allowlist", () => {
  test("allows browser assets and blocks source files, traversal, and hidden paths", () => {
    assert.equal(assetContentType("assets/index.css"), "text/css; charset=utf-8");
    assert.equal(assetContentType("assets/index.mjs"), "text/javascript; charset=utf-8");
    assert.equal(assetContentType("images/logo.webp"), "image/webp");
    assert.equal(assetContentType(".env"), null);
    assert.equal(assetContentType("assets/../secret.css"), null);
    assert.equal(assetContentType("assets/.private/app.css"), null);
    assert.equal(assetContentType("README.md"), null);
  });
});

describe("compiled asset URL rewriting", () => {
  test("moves root-relative bundles to the signed asset base without changing external URLs", () => {
    const base = "https://project.example/api/public/assets/signed/";
    const html = `<script src="/assets/index.js"></script><link href="/_next/static/app.css" rel="stylesheet"><img src="/images/logo.png"><script src="https://cdn.example/library.js"></script>`;
    const result = rewriteAssetReferences(html, base);
    assert.match(result, new RegExp(`src="${base}assets/index\\.js"`));
    assert.match(result, new RegExp(`href="${base}_next/static/app\\.css"`));
    assert.match(result, new RegExp(`src="${base}images/logo\\.png"`));
    assert.match(result, /src="https:\/\/cdn\.example\/library\.js"/);
  });

  test("resolves relative stylesheet fonts and images against the stylesheet location", () => {
    const base = "https://project.example/api/public/assets/signed/";
    const css = `@font-face{src:url(../fonts/font.woff2)}.hero{background:url("./hero.webp")}.external{background:url(https://cdn.example/bg.png)}`;
    const result = rewriteCssUrls(css, "assets/css/index.css", base);
    assert.match(result, /url\("https:\/\/project\.example\/api\/public\/assets\/signed\/assets\/fonts\/font\.woff2"\)/);
    assert.match(result, /url\("https:\/\/project\.example\/api\/public\/assets\/signed\/assets\/css\/hero\.webp"\)/);
    assert.match(result, /url\(https:\/\/cdn\.example\/bg\.png\)/);
  });
});

describe("signed asset grants", () => {
  test("round-trips a signed grant and rejects tampering", async () => {
    const url = await assetBase(grant, "https://project.example", "test-signing-secret");
    const value = url.split("/api/public/assets/")[1]?.replace(/\/$/, "");
    assert.ok(value);
    assert.deepEqual(await verifyAssetGrant(value, "test-signing-secret"), grant);
    assert.equal(await verifyAssetGrant(`${value}x`, "test-signing-secret"), null);
    assert.equal(await verifyAssetGrant(value, "another-secret"), null);
  });

  test("rejects expired grants and malformed revision identifiers", async () => {
    const expired = await assetBase({ ...grant, expires: Date.now() - 1 }, "https://project.example", "test-signing-secret");
    const expiredValue = expired.split("/api/public/assets/")[1]?.replace(/\/$/, "") ?? "";
    assert.equal(await verifyAssetGrant(expiredValue, "test-signing-secret"), null);

    const malformed = await assetBase({ ...grant, sha: "latest" }, "https://project.example", "test-signing-secret");
    const malformedValue = malformed.split("/api/public/assets/")[1]?.replace(/\/$/, "") ?? "";
    assert.equal(await verifyAssetGrant(malformedValue, "test-signing-secret"), null);
  });
});
