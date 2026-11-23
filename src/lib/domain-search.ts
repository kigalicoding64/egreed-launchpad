export const SEARCH_TLDS = ["com", "africa", "co.uk", "tech", "io", "dev", "org", "net", "app", "co"] as const;

/** Turn user input ("My Brand", "mybrand.com") into candidate domains. */
export function buildCandidates(input: string): string[] {
  const clean = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  if (!clean) return [];
  const dot = clean.indexOf(".");
  const label = (dot === -1 ? clean : clean.slice(0, dot)).replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "").slice(0, 63);
  if (!label) return [];
  const typed = dot === -1 ? null : clean.slice(dot + 1);
  const tlds = typed ? [typed, ...SEARCH_TLDS.filter((t) => t !== typed)] : [...SEARCH_TLDS];
  return tlds.map((t) => `${label}.${t}`);
}

export function registrarLinks(domain: string) {
  const d = encodeURIComponent(domain);
  return [
    { name: "Namecheap", url: `https://www.namecheap.com/domains/registration/results/?domain=${d}` },
    { name: "Porkbun", url: `https://porkbun.com/checkout/search?q=${d}` },
    { name: "Cloudflare", url: `https://domains.cloudflare.com/?domain=${d}` },
  ];
}
