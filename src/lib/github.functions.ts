import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GH = "https://api.github.com";
const headers = (token?: string): Record<string, string> => ({
  Accept: "application/vnd.github+json",
  "User-Agent": "egreed-deploy",
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
});

/** Verify a GitHub token against the real GitHub API and store it server-side. */
export const connectGithubToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { token: string }) => {
    const token = String(i?.token ?? "").trim();
    if (!/^(gh[pousr]_|github_pat_)[A-Za-z0-9_]{20,255}$/.test(token))
      throw new Error("That doesn't look like a GitHub token (it should start with ghp_ or github_pat_).");
    return { token };
  })
  .handler(async ({ data, context }) => {
    const res = await fetch(`${GH}/user`, { headers: headers(data.token) });
    if (!res.ok) throw new Error(`GitHub rejected this token (${res.status}). Check it hasn't expired.`);
    const user = (await res.json()) as { login: string; id: number; avatar_url: string; type: string };
    const scopes = res.headers.get("x-oauth-scopes");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await context.supabase
      .from("github_connections").select("id").eq("github_user_id", String(user.id)).maybeSingle();
    let id = existing?.id as string | undefined;
    if (!id) {
      const { data: row, error } = await context.supabase.from("github_connections").insert({
        user_id: context.userId, github_username: user.login, github_user_id: String(user.id),
        avatar_url: user.avatar_url, account_type: user.type === "Organization" ? "organization" : "user",
      }).select("id").single();
      if (error) throw new Error(error.message);
      id = row.id;
    }
    const { error: tErr } = await (supabaseAdmin as any).from("github_tokens").upsert({
      connection_id: id, user_id: context.userId, access_token: data.token, scopes,
    });
    if (tErr) throw new Error(tErr.message);
    return { id, login: user.login };
  });

async function userTokens(userId: string): Promise<string[]> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await (supabaseAdmin as any)
    .from("github_tokens").select("access_token").eq("user_id", userId);
  return ((data ?? []) as { access_token: string }[]).map((r) => r.access_token);
}

/** Server-only helper: first token of this user that can read owner/repo. */
export async function tokenForRepo(userId: string, owner: string, repo: string) {
  for (const t of await userTokens(userId)) {
    const r = await fetch(`${GH}/repos/${owner}/${repo}`, { headers: headers(t) });
    if (r.ok) return t;
  }
  return undefined;
}

/** Real repositories (public + private) from every connected GitHub account. */
export const listGithubRepos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const out: { full_name: string; html_url: string; private: boolean; default_branch: string; language: string | null; updated_at: string }[] = [];
    const seen = new Set<string>();
    for (const t of await userTokens(context.userId)) {
      const r = await fetch(`${GH}/user/repos?per_page=100&sort=updated`, { headers: headers(t) });
      if (!r.ok) continue;
      for (const x of (await r.json()) as typeof out) {
        if (seen.has(x.full_name)) continue;
        seen.add(x.full_name);
        out.push({ full_name: x.full_name, html_url: x.html_url, private: x.private, default_branch: x.default_branch, language: x.language, updated_at: x.updated_at });
      }
    }
    return out;
  });

/** Fetch the real source tree of a repo (uses the user's token for private repos). */
export const fetchRepoSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { owner: string; repo: string; branch: string }) => {
    const ok = /^[\w.-]+$/;
    if (!ok.test(i.owner) || !ok.test(i.repo) || !/^[\w./-]+$/.test(i.branch)) throw new Error("Invalid repository");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { owner, repo, branch } = data;
    const token = await tokenForRepo(context.userId, owner, repo);
    const tr = await fetch(`${GH}/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`, { headers: headers(token) });
    if (!tr.ok)
      throw new Error(
        tr.status === 404
          ? `Couldn't find ${owner}/${repo}@${branch}. If it's private, connect a GitHub token that can read it in Settings.`
          : `GitHub returned ${tr.status} for ${owner}/${repo}.`,
      );
    const tree = (await tr.json()) as { tree: { path: string; type: string; size?: number }[] };
    const TEXT = /\.(m?[jt]sx?|cjs|json|css|scss|less|html?|md|txt|ya?ml|toml|svg|xml|vue|svelte|astro|py|sh|example|gitignore|npmrc)$|^[^.]+$/i;
    const blobs = tree.tree.filter((t) => t.type === "blob" && (t.size ?? 0) < 300_000 &&
      !/(^|\/)(node_modules|dist|build|\.next|\.git)\//.test(t.path) &&
      !/(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?)$/.test(t.path) &&
      TEXT.test(t.path.split("/").pop() ?? "")).slice(0, 400);
    const files: Record<string, string> = {};
    const q = [...blobs];
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (q.length) {
        const b = q.shift()!;
        const r = await fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${b.path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
        if (r.ok) files[b.path] = await r.text();
      }
    }));
    return { files, private: !!token };
  });
