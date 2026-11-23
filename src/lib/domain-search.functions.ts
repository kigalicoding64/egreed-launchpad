import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { buildCandidates } from "./domain-search";

export type DomainAvailability = { domain: string; status: "available" | "registered" | "unknown" };

async function check(domain: string): Promise<DomainAvailability> {
  try {
    const r = await fetch(`https://rdap.org/domain/${domain}`, { headers: { accept: "application/rdap+json" }, redirect: "follow" });
    if (r.status === 404) return { domain, status: "available" };
    if (r.ok) return { domain, status: "registered" };
  } catch { /* fall through to DNS */ }
  try {
    const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${domain}&type=NS`, { headers: { accept: "application/dns-json" } });
    const j = (await r.json()) as { Status?: number; Answer?: unknown[]; Authority?: unknown[] };
    if (j.Status === 3) return { domain, status: "available" }; // NXDOMAIN
    if (j.Status === 0) return { domain, status: "registered" };
  } catch { /* ignore */ }
  return { domain, status: "unknown" };
}

export const searchDomains = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { query: string }) => ({ query: String(input.query ?? "").slice(0, 120) }))
  .handler(async ({ data }) => {
    const candidates = buildCandidates(data.query);
    const results = await Promise.all(candidates.map(check));
    return { results };
  });
