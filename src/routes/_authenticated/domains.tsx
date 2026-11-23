import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Globe, ExternalLink, ShieldCheck, RefreshCw, Loader2, Zap, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader } from "@/components/dashboard/DashboardShell";
import { StatusBadge } from "@/components/brand/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  useAddDomain,
  useDomains,
  useIsAdmin,
  useProjects,
  useRootDomain,
  useRefreshDomain,
  useSyncEdgeRouting,
  useVerifyCustomDomain,
} from "@/lib/queries";
import { SSL_STATUS_META, DNS_STATUS_META } from "@/lib/egreed";
import { DomainSearch } from "@/components/dashboard/DomainSearch";
import { PlatformDomainsAdmin } from "@/components/dashboard/PlatformDomainsAdmin";


export const Route = createFileRoute("/_authenticated/domains")({
  component: DomainsPage,
});

function DomainsPage() {
  const { data: domains, isLoading } = useDomains();
  const { data: projects } = useProjects();
  const { data: isAdmin } = useIsAdmin();
  const ROOT_DOMAIN = useRootDomain();
  const refresh = useRefreshDomain();
  const syncEdge = useSyncEdgeRouting();
  const addDomain = useAddDomain();
  const verify = useVerifyCustomDomain();
  const [setup, setSetup] = useState<{ domain: string; host: string } | null>(null);

  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [domainInput, setDomainInput] = useState("");
  const [primary, setPrimary] = useState(false);

  const submitDomain = () => {
    if (!projectId) return toast.error("Choose a project");
    if (!domainInput.trim()) return toast.error("Enter a domain");
    addDomain.mutate(
      { projectId, domain: domainInput, primary },
      {
        onSuccess: (r: { external: boolean; logs: string[]; domain: { full_domain: string } }) => {
          toast.success(r.external ? "Domain added — now configure your registrar" : "Domain added and provisioning started");
          if (r.external) {
            const fd = r.domain.full_domain;
            const parts = fd.split(".");
            setSetup({ domain: fd, host: parts.length > 2 ? parts.slice(0, -2).join(".") : "@" });
          }
          setOpen(false);
          setDomainInput("");
          setPrimary(false);
        },
        onError: (e) => toast.error(e instanceof Error ? e.message : "Could not add the domain"),
      },
    );
  };


  const projectName = (id: string) => projects?.find((p) => p.id === id)?.name ?? "Project";

  return (
    <div>
      <PageHeader
        title="Domains"
        description={ROOT_DOMAIN
        ? `Subdomains assigned under ${ROOT_DOMAIN} with automatic DNS + SSL.`
        : "Subdomains under the main platform domain with automatic DNS + SSL."}
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/40 p-4">
        <div className="flex items-start gap-3">
          <Zap className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <p className="text-sm text-muted-foreground">
            Edge routing serves every project subdomain on the main platform domain from the
            EGREED edge network. Re-sync after changing DNS or the platform origin.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          disabled={syncEdge.isPending}
          onClick={() =>
            syncEdge.mutate(undefined, {
              onSuccess: (r: { pattern: string }) => toast.success(`Edge routing synced — ${r.pattern}`),
              onError: (e: unknown) =>
                toast.error(e instanceof Error ? e.message : "Edge routing sync failed"),
            })
          }
        >
          {syncEdge.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Zap className="h-4 w-4" />
          )}
          Sync edge routing
        </Button>
        <Button size="sm" variant="hero" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          Connect your domain
        </Button>
      </div>

      <DomainSearch onConnect={(d) => { setDomainInput(d); setOpen(true); }} />

      {isAdmin && <PlatformDomainsAdmin />}

      <Dialog open={!!setup} onOpenChange={(o) => !o && setSetup(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Configure your registrar</DialogTitle>
            <DialogDescription>
              Sign in where you bought <span className="font-mono">{setup?.domain}</span> (GoDaddy,
              Namecheap, Cloudflare, Google, etc.), open its DNS settings and add this record.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-3 gap-3 rounded-xl bg-background/50 p-4 font-mono text-xs">
            <div><p className="text-muted-foreground">Type</p><p className="text-foreground">CNAME</p></div>
            <div><p className="text-muted-foreground">Name / Host</p><p className="break-all text-foreground">{setup?.host}</p></div>
            <div><p className="text-muted-foreground">Value / Target</p><p className="break-all text-foreground">ingress.{ROOT_DOMAIN}</p></div>
          </div>
          <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
            <li>Delete any existing A, AAAA or CNAME record for the same name first.</li>
            <li>For a root domain (mycompany.com) use CNAME flattening / ALIAS if your registrar supports it, or connect <span className="font-mono">www</span> instead.</li>
            <li>If you use Cloudflare, set the record to "DNS only" (grey cloud).</li>
            <li>Changes usually apply within minutes, up to 48 hours. Then press Verify.</li>
          </ul>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard?.writeText(`ingress.${ROOT_DOMAIN}`);
                toast.success("Target copied");
              }}
            >
              Copy target
            </Button>
            <Button variant="hero" onClick={() => setSetup(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connect a domain</DialogTitle>
            <DialogDescription>
              Bring a domain you own from any registrar. Enter the full domain, e.g.{" "}
              <span className="font-mono">app.mycompany.com</span>
              {isAdmin && (
                <> — admins can also enter a label like <span className="font-mono">shop</span> for{" "}
                <span className="font-mono">shop.{ROOT_DOMAIN}</span></>
              )}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Project</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a project" />
                </SelectTrigger>
                <SelectContent>
                  {(projects ?? []).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="domain-input">Domain</Label>
              <Input
                id="domain-input"
                value={domainInput}
                placeholder={`shop  or  app.mycompany.com`}
                onChange={(e) => setDomainInput(e.target.value)}
                className="font-mono"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                checked={primary}
                onChange={(e) => setPrimary(e.target.checked)}
                className="h-4 w-4 accent-[hsl(var(--primary))]"
              />
              Make this the project&apos;s primary domain
            </label>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="hero" onClick={submitDomain} disabled={addDomain.isPending}>
              {addDomain.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add domain
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>




      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : (domains ?? []).length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 py-20 text-center">
          <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/12 text-primary">
            <Globe className="h-6 w-6" />
          </span>
          <h3 className="mt-5 text-lg font-semibold text-foreground">No domains yet</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Deploy a project to get a domain automatically.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="hidden grid-cols-[1fr_130px_110px_110px_90px] gap-4 border-b border-border px-5 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:grid">
            <span>Domain</span>
            <span>Project</span>
            <span>DNS</span>
            <span>SSL</span>
            <span className="text-right">Renew</span>
          </div>
          <div className="divide-y divide-border">
            {(domains ?? []).map((d) => {
              const ssl = SSL_STATUS_META[d.ssl_status];
              const dns = DNS_STATUS_META[d.dns_status];
              return (
                <div
                  key={d.id}
                  className="grid grid-cols-1 gap-2 px-5 py-4 sm:grid-cols-[1fr_130px_110px_110px_90px] sm:items-center sm:gap-4"
                >
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 shrink-0 text-primary" />
                    <a
                      href={`https://${d.full_domain}`}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate font-mono text-sm text-foreground hover:text-primary"
                    >
                      {d.full_domain}
                    </a>
                    <ExternalLink className="h-3 w-3 text-muted-foreground" />
                  </div>
                  <Link
                    to="/projects/$id"
                    params={{ id: d.project_id }}
                    className="truncate text-sm text-muted-foreground hover:text-foreground"
                  >
                    {projectName(d.project_id)}
                  </Link>
                  <StatusBadge tone={dns.tone} label={dns.label} pulse={d.dns_status === "active"} />
                  <StatusBadge tone={ssl.tone} label={ssl.label} pulse={d.ssl_status === "active"} />
                  <div className="flex items-center gap-2 sm:justify-end">
                    {!d.full_domain.endsWith(`.${ROOT_DOMAIN}`) && (
                      <button
                        onClick={() => {
                          const parts = d.full_domain.split(".");
                          setSetup({ domain: d.full_domain, host: parts.length > 2 ? parts.slice(0, -2).join(".") : "@" });
                        }}
                        className="text-xs text-primary hover:underline"
                      >
                        Setup
                      </button>
                    )}
                    <button
                      onClick={() =>
                        d.full_domain.endsWith(`.${ROOT_DOMAIN}`)
                          ? refresh.mutate(d.id, {
                              onSuccess: () => toast.success("DNS re-checked & SSL renewed"),
                              onError: (e) =>
                                toast.error(e instanceof Error ? e.message : "Refresh failed"),
                            })
                          : verify.mutate(d.id, {
                              onSuccess: (r: { ok: boolean; message: string }) =>
                                r.ok ? toast.success(r.message) : toast.warning(r.message),
                              onError: (e) =>
                                toast.error(e instanceof Error ? e.message : "Verify failed"),
                            })
                      }
                      disabled={refresh.isPending}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      aria-label="Renew SSL"
                    >
                      {refresh.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}


      <div className="mt-6 flex items-start gap-3 rounded-2xl border border-border bg-card/40 p-5">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <p className="text-sm text-muted-foreground">
          Custom domains are available on Pro and Team plans. Point your own domain and EGREED
          Deploy provisions SSL automatically.
        </p>
      </div>
    </div>
  );
}
