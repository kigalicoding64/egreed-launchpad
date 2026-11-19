import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const BUILD_BRANCH = "egreed-build";
const WORKFLOW_PATH = ".github/workflows/egreed-build.yml";

/** GitHub Actions workflow: installs, builds, and pushes the compiled site to the egreed-build branch. */
export function workflowYaml(branch: string): string {
  return `name: EGREED Deploy build
on:
  push:
    branches: [${branch}]
  workflow_dispatch: {}
permissions:
  contents: write
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - uses: oven-sh/setup-bun@v2
      - name: Install
        run: |
          if [ -f bun.lock ] || [ -f bun.lockb ]; then bun install
          elif [ -f pnpm-lock.yaml ]; then npx -y pnpm install
          elif [ -f yarn.lock ]; then yarn install
          else npm install; fi
      - name: Build
        run: npm run build --if-present
      - name: Prepare static output
        run: |
          cat > /tmp/egreed-prepare.mjs <<'JS'
          import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url";
          const dirs = ["dist/client", "dist", "build", "out", ".output/public", "public"];
          const src = dirs.find((d) => fs.existsSync(d) && fs.statSync(d).isDirectory()) ?? ".";
          fs.rmSync("egreed-out", { recursive: true, force: true });
          fs.cpSync(src, "egreed-out", { recursive: true });
          const idx = "egreed-out/index.html";
          if (!fs.existsSync(idx)) {
            for (const s of ["dist/server/server.js", "dist/server/index.js", "dist/server/index.mjs"]) {
              if (!fs.existsSync(s)) continue;
              try {
                const m = await import(pathToFileURL(path.resolve(s)).href);
                const h = m.default?.fetch ?? m.default;
                const res = await h(new Request("http://localhost/"), {}, { waitUntil() {}, passThroughOnException() {} });
                fs.writeFileSync(idx, await res.text());
                break;
              } catch (e) { console.error("prerender failed", e); }
            }
          }
          const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
          for (const f of walk("egreed-out").filter((f) => f.endsWith(".html"))) {
            const depth = path.relative("egreed-out", path.dirname(f)).split(path.sep).filter(Boolean).length;
            const pre = depth ? "../".repeat(depth) : "./";
            fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/(src|href)="\\/(?!\\/)/g, \`$1="\${pre}\`));
          }
          JS
          node /tmp/egreed-prepare.mjs
      - name: Publish to ${BUILD_BRANCH}
        uses: peaceiris/actions-gh-pages@v4
        with:
          github_token: \${{ secrets.GITHUB_TOKEN }}
          publish_branch: ${BUILD_BRANCH}
          publish_dir: ./egreed-out
          force_orphan: true
`;
}

/** Commit the EGREED build workflow into the project's GitHub repository. */
export const setupGithubBuild = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: { projectId: string }) => {
    if (!i?.projectId) throw new Error("projectId is required");
    return i;
  })
  .handler(async ({ data, context }) => {
    const { data: project } = await context.supabase
      .from("projects").select("*").eq("id", data.projectId).maybeSingle();
    if (!project || project.user_id !== context.userId) throw new Error("Project not found");
    const { parseRepo } = await import("@/lib/preview.server");
    const ref = parseRepo(project.repository_url ?? "", project.repository_name ?? "");
    if (!ref) throw new Error("This project isn't linked to a GitHub repository.");
    const { tokenForRepo } = await import("@/lib/github.functions");
    const token = await tokenForRepo(context.userId, ref.owner, ref.repo);
    if (!token) throw new Error("Connect a GitHub token that can access this repository in Settings first.");
    const h = { Accept: "application/vnd.github+json", "User-Agent": "egreed-deploy", Authorization: `Bearer ${token}` };
    const url = `https://api.github.com/repos/${ref.owner}/${ref.repo}/contents/${WORKFLOW_PATH}`;
    const branch = project.branch ?? "main";
    const existing = await fetch(`${url}?ref=${encodeURIComponent(branch)}`, { headers: h });
    const sha = existing.ok ? ((await existing.json()) as { sha: string }).sha : undefined;
    const content = btoa(unescape(encodeURIComponent(workflowYaml(branch))));
    const res = await fetch(url, {
      method: "PUT",
      headers: { ...h, "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Add EGREED Deploy build workflow", content, branch, ...(sha ? { sha } : {}) }),
    });
    if (!res.ok) {
      const body = await res.text();
      if (res.status === 403 || res.status === 404)
        throw new Error("GitHub refused to add the workflow. Your token needs the 'repo' and 'workflow' permissions — reconnect it in Settings.");
      throw new Error(`GitHub returned ${res.status}: ${body.slice(0, 200)}`);
    }
    return { ok: true, actionsUrl: `https://github.com/${ref.owner}/${ref.repo}/actions` };
  });
