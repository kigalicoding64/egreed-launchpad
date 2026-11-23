import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Search, Loader2, ExternalLink, Plus, Check, X, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { searchDomains, type DomainAvailability } from "@/lib/domain-search.functions";
import { registrarLinks } from "@/lib/domain-search";

export function DomainSearch({ onConnect }: { onConnect: (domain: string) => void }) {
  const search = useServerFn(searchDomains);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<DomainAvailability[] | null>(null);

  const run = async () => {
    if (!q.trim()) return;
    setBusy(true);
    try {
      const r = await search({ data: { query: q } });
      setResults(r.results);
      if (r.results.length === 0) toast.error("Enter a valid name, e.g. mybrand");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Search failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mb-5 rounded-2xl border border-border bg-card/40 p-5">
      <h3 className="font-display text-base font-semibold text-foreground">Find a domain</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Check if a name is free, buy it at a trusted registrar, then connect it to your project.
      </p>
      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); void run(); }}>
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="mybrand or mybrand.africa" className="font-mono" />
        <Button type="submit" variant="hero" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          Search
        </Button>
      </form>
      {results && results.length > 0 && (
        <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
          {results.map((r) => (
            <li key={r.domain} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="flex items-center gap-2">
                {r.status === "available" ? <Check className="h-4 w-4 text-success" /> : r.status === "registered" ? <X className="h-4 w-4 text-muted-foreground" /> : <HelpCircle className="h-4 w-4 text-muted-foreground" />}
                <span className="font-mono text-sm text-foreground">{r.domain}</span>
                <span className={r.status === "available" ? "text-xs text-success" : "text-xs text-muted-foreground"}>
                  {r.status === "available" ? "Available" : r.status === "registered" ? "Taken" : "Couldn't check"}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {r.status !== "registered" && registrarLinks(r.domain).map((l) => (
                  <Button key={l.name} asChild size="sm" variant="outline">
                    <a href={l.url} target="_blank" rel="noreferrer">{l.name} <ExternalLink className="h-3 w-3" /></a>
                  </Button>
                ))}
                <Button size="sm" variant="ghost" onClick={() => onConnect(r.domain)}>
                  <Plus className="h-4 w-4" /> {r.status === "registered" ? "I own it — connect" : "Connect"}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
