import { assetContentType, rewriteAssetReferences } from "./site-assets";

interface AssetGrant { projectId: string; sha: string; root: string; expires: number }
const encode = (value: Uint8Array) => btoa(String.fromCharCode(...value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const decode = (value: string) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
async function signingKey(secret: string) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
export async function assetBase(grant: AssetGrant, origin: string, secret: string): Promise<string> {
  if (!secret) throw new Error("Site asset delivery is not configured yet. Please try again after configuration is complete.");
  const payload = encode(new TextEncoder().encode(JSON.stringify(grant)));
  const signature = encode(new Uint8Array(await crypto.subtle.sign("HMAC", await signingKey(secret), new TextEncoder().encode(payload))));
  return `${origin}/api/public/assets/${payload}.${signature}/`;
}
export async function verifyAssetGrant(value: string, secret: string): Promise<AssetGrant | null> {
  try {
    const [payload, signature] = value.split(".");
    if (!payload || !signature || !secret || value.length > 2048) return null;
    if (!await crypto.subtle.verify("HMAC", await signingKey(secret), decode(signature), new TextEncoder().encode(payload))) return null;
    const grant = JSON.parse(new TextDecoder().decode(decode(payload))) as AssetGrant;
    if (!/^[a-f0-9-]{36}$/.test(grant.projectId) || !/^[a-f0-9]{40}$/.test(grant.sha) || typeof grant.root !== "string" || typeof grant.expires !== "number") return null;
    if (grant.expires !== 0 && grant.expires < Date.now()) return null;
    return grant;
  } catch { return null; }
}

export async function serveSiteAsset(request: Request, grantValue: string, path: string, secret: string): Promise<Response> {
  const type = assetContentType(path);
  const grant = await verifyAssetGrant(grantValue, secret);
  const fail = (status: number) => new Response("Asset unavailable", { status, headers: { "cache-control": "no-store", "access-control-allow-origin": "*" } });
  if (!grant || !type) return fail(404);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: project } = await supabaseAdmin.from("projects").select("id, user_id, repository_url, repository_name").eq("id", grant.projectId).maybeSingle();
  if (!project) return fail(404);
  // Permanent grants can serve only an actively published revision, not arbitrary private source.
  if (grant.expires === 0) {
    const { data } = await supabaseAdmin.from("published_builds").select("id").eq("project_id", project.id).eq("commit_hash", grant.sha).limit(1).maybeSingle();
    if (!data) return fail(404);
  }
  const { parseRepo } = await import("./preview.server");
  const ref = parseRepo(project.repository_url, project.repository_name);
  if (!ref) return fail(404);
  const { tokenForRepo } = await import("./github.functions");
  const token = await tokenForRepo(project.user_id, ref.owner, ref.repo);
  const file = `${grant.root}${path}`.split("/").map(encodeURIComponent).join("/");
  const upstream = await fetch(`https://raw.githubusercontent.com/${encodeURIComponent(ref.owner)}/${encodeURIComponent(ref.repo)}/${grant.sha}/${file}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {}, redirect: "error",
  });
  if (!upstream.ok) return fail(upstream.status === 404 ? 404 : 502);
  const base = `${new URL(request.url).origin}/api/public/assets/${grantValue}/`;
  const body = /\.(css|m?js)$/i.test(path) ? rewriteAssetReferences(await upstream.text(), base) : upstream.body;
  return new Response(body, { headers: {
    "content-type": type, "x-content-type-options": "nosniff", "access-control-allow-origin": "*",
    "cache-control": grant.expires === 0 ? "public, max-age=86400, immutable" : "private, max-age=300",
    "referrer-policy": "no-referrer",
  } });
}