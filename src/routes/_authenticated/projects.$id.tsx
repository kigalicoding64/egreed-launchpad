import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowLeft,
  ExternalLink,
  GitBranch,
  RefreshCw,
  Trash2,
  Plus,
  Loader2,
  Copy,
  Rocket,
  Terminal,
  History,
  Eye,
  EyeOff,
  Save,
  Undo2,
  ShieldAlert,
  Sparkles,
  Download,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { StatusBadge } from "@/components/brand/StatusBadge";
import { Code2 } from "lucide-react";
import { setupGithubBuild } from "@/lib/github-build.functions";
import { useServerFn } from "@tanstack/react-start";
import { AppPreview } from "@/components/dashboard/AppPreview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  useProject,
  useDeployments,
  useDomains,
  useEnvVars,
  useRedeploy,
  useDeleteProject,
  useUpdateProject,
  useAddEnvVar,
  useDeleteEnvVar,
  useProvisionDomain,
  useRefreshDomain,
  useRollback,
  useRollbackToLastGood,
  useEnvChecklist,
  useUpdateEnvVar,
} from "@/lib/queries";
import {
  PROJECT_STATUS_META,
  DEPLOY_STATUS_META,
  SSL_STATUS_META,
  DNS_STATUS_META,
  DNS_TARGET,
  frameworkMeta,
  buildLogsFor,
  buildPlanFor,
  type EnvTarget,
  type Deployment,
} from "@/lib/egreed";
import { formatDistanceToNow, format } from "date-fns";

export const Route = createFileRoute("/_authenticated/projects/$id")({
  component: ProjectDetail,
});

function ProjectDetail() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const { data: project, isLoading } = useProject(id);
  const redeploy = useRedeploy();
  const del = useDeleteProject();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-32 rounded-2xl" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="flex flex-col items-center py-20 text-center">
        <h2 className="text-lg font-semibold text-foreground">Project not found</h2>
        <Button asChild variant="outline" className="mt-4">
          <Link to="/projects">Back to projects</Link>
        </Button>
      </div>
    );
  }

  const fm = frameworkMeta(project.framework);
  const meta = PROJECT_STATUS_META[project.status];

  return (
    <div>
      <Link
        to="/projects"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> Projects
      </Link>

      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-foreground">
            <fm.icon className="h-6 w-6" />
          </span>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-foreground">{project.name}</h1>
              <StatusBadge tone={meta.tone} label={meta.label} pulse={project.status === "online"} />
            </div>
            <a
              href={`https://${project.domain}`}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs text-primary hover:underline"
            >
              {project.domain} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="hero" asChild>
            <Link to="/ide/$id" params={{ id: project.id }}>
              <Code2 className="h-4 w-4" /> Code Studio
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/workspace/$id" params={{ id: project.id }}>
              <Code2 className="h-4 w-4" /> Open workspace
            </Link>
          </Button>

          <Button
            variant="hero"
            onClick={() =>
              redeploy.mutate(project, {
                onSuccess: () =>
                  toast.success("Your live site is updated", {
                    description: project.domain ?? undefined,
                    action: project.domain
                      ? { label: "Visit", onClick: () => window.open(`https://${project.domain}`, "_blank") }
                      : undefined,
                  }),
                onError: (e) => toast.error(e instanceof Error ? e.message : "Deploy failed"),
              })
            }
            disabled={redeploy.isPending}
          >
            {redeploy.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {redeploy.isPending ? "Deploying…" : "Deploy live"}
          </Button>
          {project.source_type !== "upload" && <SetupBuildButton projectId={project.id} />}
          <Button asChild variant="hero">
            <a href={`https://${project.domain}`} target="_blank" rel="noreferrer">
              Visit <ExternalLink className="h-4 w-4" />
            </a>
          </Button>
        </div>
      </div>

      <RollbackBanner projectId={project.id} />

      <Tabs defaultValue="overview" className="mt-6">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
          <TabsTrigger value="deployments">Deployments</TabsTrigger>
          <TabsTrigger value="logs">Logs</TabsTrigger>
          <TabsTrigger value="env">Environment</TabsTrigger>
          <TabsTrigger value="domain">Domain</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-6">
          <OverviewTab project={project} />
        </TabsContent>
        <TabsContent value="preview" className="mt-6">
          <AppPreview project={project} />
        </TabsContent>
        <TabsContent value="deployments" className="mt-6">
          <DeploymentsTab projectId={project.id} />
        </TabsContent>
        <TabsContent value="logs" className="mt-6">
          <LogsTab projectId={project.id} fallback={buildLogsFor(project)} />
        </TabsContent>
        <TabsContent value="env" className="mt-6">
          <EnvTab projectId={project.id} />
        </TabsContent>
        <TabsContent value="domain" className="mt-6">
          <DomainTab projectId={project.id} />
        </TabsContent>
        <TabsContent value="settings" className="mt-6">
          <SettingsTab
            project={project}
            onDeleted={() => {
              toast.success("Project deleted");
              navigate({ to: "/projects" });
            }}
            del={del}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ---------- Overview ---------- */
function OverviewTab({ project }: { project: ReturnType<typeof useProject>["data"] & {} }) {
  const fm = frameworkMeta(project.framework);
  const plan = buildPlanFor(project.framework, project);
  const rows = [
    { label: "Repository", value: project.repository_name, mono: true },
    { label: "Framework", value: fm.label },
    { label: "Branch", value: project.branch, mono: true },
    { label: "Install command", value: plan.installCommand, mono: true },
    { label: "Build command", value: plan.buildCommand, mono: true },
    { label: "Start command", value: plan.startCommand, mono: true },
    { label: "Output directory", value: plan.outputDir, mono: true },
    { label: "Domain", value: project.domain ?? "—", mono: true },
    { label: "Created", value: format(new Date(project.created_at), "PPP") },
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div className="rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h3 className="font-semibold text-foreground">Project details</h3>
        </div>
        <dl className="divide-y divide-border">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center justify-between gap-4 px-5 py-3.5">
              <dt className="text-sm text-muted-foreground">{r.label}</dt>
              <dd
                className={
                  "truncate text-sm text-foreground " + (r.mono ? "font-mono text-xs" : "")
                }
              >
                {r.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="rounded-2xl border border-primary/25 bg-primary/8 p-5">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Rocket className="h-5 w-5" />
        </span>
        <h3 className="mt-4 font-semibold text-foreground">Continuous deployment</h3>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {project.auto_deploy
            ? "Every push to your branch triggers a new build automatically."
            : "Auto-deploy is off. Redeploy manually from this page."}
        </p>
      </div>
    </div>
  );
}

/* ---------- Deployments ---------- */
function DeploymentsTab({ projectId }: { projectId: string }) {
  const { data: deployments, isLoading } = useDeployments(projectId);
  const rollback = useRollback();
  const [rollingBack, setRollingBack] = useState<string | null>(null);
  if (isLoading) return <Skeleton className="h-40 rounded-2xl" />;
  if ((deployments ?? []).length === 0)
    return <EmptyCard icon={Rocket} text="No deployments yet." />;

  const current = deployments?.[0]?.id;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
      {(deployments ?? []).map((d) => {
        const meta = DEPLOY_STATUS_META[d.status];
        const inProgress = d.status === "building" || d.status === "deploying";
        const canRollback = d.id !== current && d.status === "online";
        return (
          <div key={d.id} className="px-5 py-4">
            <div className="flex items-center gap-4">
              <StatusBadge tone={meta.tone} label={meta.label} pulse={d.status === "online"} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {d.commit_message ?? "Deployment"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {d.triggered_by} · {d.branch}
                  {d.github_event ? ` · ${d.github_event}` : ""}
                </p>
              </div>
              <span className="font-mono text-xs text-muted-foreground">
                {d.commit_hash?.slice(0, 7)}
              </span>
              <span className="hidden w-28 text-right text-xs text-muted-foreground sm:block">
                {formatDistanceToNow(new Date(d.created_at), { addSuffix: true })}
              </span>
              {d.id === current ? (
                <StatusBadge tone="info" label="Current" />
              ) : canRollback ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={rollback.isPending}
                  onClick={() => {
                    setRollingBack(d.id);
                    rollback.mutate(d, {
                      onSuccess: () => toast.success("Rollback deployment started"),
                      onError: (e: unknown) =>
                        toast.error(e instanceof Error ? e.message : "Rollback failed"),
                      onSettled: () => setRollingBack(null),
                    });
                  }}
                >
                  {rollingBack === d.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <History className="h-3.5 w-3.5" />
                  )}
                  Rollback
                </Button>
              ) : null}
            </div>
            {inProgress && (
              <div className="mt-3 flex items-center gap-3">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{ width: `${d.progress ?? 0}%` }}
                  />
                </div>
                <span className="w-10 text-right font-mono text-xs text-muted-foreground">
                  {d.progress ?? 0}%
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Logs ---------- */
function LogsTab({ projectId, fallback }: { projectId: string; fallback: string }) {
  const { data: deployments } = useDeployments(projectId);
  const latest: Deployment | undefined = deployments?.[0];
  const logs = latest?.build_logs || fallback;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex items-center gap-2 border-b border-border px-5 py-3">
        <Terminal className="h-4 w-4 text-primary" />
        <span className="font-mono text-xs text-muted-foreground">
          build logs · {latest?.commit_hash?.slice(0, 7) ?? "latest"}
        </span>
      </div>
      <pre className="max-h-[480px] overflow-auto bg-background/60 p-5 font-mono text-xs leading-relaxed text-foreground/90">
        {logs.split("\n").map((line, i) => (
          <div
            key={i}
            className={
              line.startsWith("✓")
                ? "text-primary"
                : line.startsWith(">")
                  ? "text-foreground"
                  : "text-muted-foreground"
            }
          >
            {line}
          </div>
        ))}
      </pre>
    </div>
  );
}

/* ---------- Env ---------- */
function EnvTab({ projectId }: { projectId: string }) {
  const { data: vars, isLoading } = useEnvVars(projectId);
  const add = useAddEnvVar();
  const remove = useDeleteEnvVar();
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [target, setTarget] = useState<EnvTarget>("production");

  async function handleAdd() {
    if (!key.trim() || !value.trim()) return;
    try {
      await add.mutateAsync({ project_id: projectId, key: key.trim(), value, target });
      setKey("");
      setValue("");
      toast.success("Variable added");
    } catch {
      toast.error("Failed to add variable");
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-semibold text-foreground">Add environment variable</h3>
        <p className="text-sm text-muted-foreground">
          Values like DATABASE_URL, OPENAI_API_KEY or SECRET_KEYS.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_150px_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="k">Key</Label>
            <Input
              id="k"
              value={key}
              onChange={(e) => setKey(e.target.value.toUpperCase())}
              placeholder="OPENAI_API_KEY"
              className="font-mono text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="v">Value</Label>
            <Input
              id="v"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="sk-…"
              className="font-mono text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <Label>Target</Label>
            <Select value={target} onValueChange={(v) => setTarget(v as EnvTarget)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="production">Production</SelectItem>
                <SelectItem value="preview">Preview</SelectItem>
                <SelectItem value="development">Development</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button variant="hero" onClick={handleAdd} disabled={add.isPending}>
            <Plus className="h-4 w-4" /> Add
          </Button>
        </div>
      </div>

      <EnvChecklistPanel projectId={projectId} />

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        {isLoading ? (
          <Skeleton className="m-5 h-10" />
        ) : (vars ?? []).length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">
            No environment variables yet.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {(vars ?? []).map((v) => (
              <EnvRow key={v.id} envVar={v} projectId={projectId} onRemove={remove} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function EnvRow({
  envVar: v,
  projectId,
  onRemove,
}: {
  envVar: { id: string; key: string; value: string; target: EnvTarget };
  projectId: string;
  onRemove: ReturnType<typeof useDeleteEnvVar>;
}) {
  const update = useUpdateEnvVar();
  const [revealed, setRevealed] = useState(false);
  const [draft, setDraft] = useState(v.value);
  const dirty = draft !== v.value;

  return (
    <div className="flex flex-wrap items-center gap-3 px-5 py-3.5">
      <span className="font-mono text-sm font-medium text-foreground">{v.key}</span>
      {revealed ? (
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="h-8 flex-1 font-mono text-xs"
        />
      ) : (
        <span className="flex-1 truncate font-mono text-xs text-muted-foreground">
          {"•".repeat(Math.min(v.value.length, 16))}
        </span>
      )}
      <StatusBadge tone="muted" label={v.target} />
      {dirty && revealed && (
        <button
          onClick={() =>
            update.mutate(
              { id: v.id, project_id: projectId, value: draft },
              { onSuccess: () => toast.success("Variable updated") },
            )
          }
          className="text-primary transition-colors hover:text-primary/80"
          aria-label="Save variable"
        >
          <Save className="h-4 w-4" />
        </button>
      )}
      <button
        onClick={() => navigator.clipboard.writeText(v.value).then(() => toast.success("Copied"))}
        className="text-muted-foreground transition-colors hover:text-foreground"
        aria-label="Copy value"
      >
        <Copy className="h-4 w-4" />
      </button>
      <button
        onClick={() => {
          setDraft(v.value);
          setRevealed((r) => !r);
        }}
        className="text-muted-foreground transition-colors hover:text-foreground"
        aria-label={revealed ? "Hide value" : "Reveal value"}
      >
        {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
      <button
        onClick={() =>
          onRemove.mutate(
            { id: v.id, project_id: projectId },
            { onSuccess: () => toast.success("Removed") },
          )
        }
        className="text-muted-foreground transition-colors hover:text-destructive"
        aria-label="Delete variable"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

/* ---------- Domain ---------- */
function DomainTab({ projectId }: { projectId: string }) {
  const { data: domains, isLoading } = useDomains(projectId);
  const provision = useProvisionDomain();
  const refresh = useRefreshDomain();
  if (isLoading) return <Skeleton className="h-32 rounded-2xl" />;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-2xl border border-border bg-card/40 p-4">
        <p className="text-sm text-muted-foreground">
          DNS records are created on Cloudflare and SSL is provisioned automatically.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            provision.mutate(projectId, {
              onSuccess: () => toast.success("DNS + SSL provisioning triggered"),
              onError: (e) => toast.error(e instanceof Error ? e.message : "Provisioning failed"),
            })
          }
          disabled={provision.isPending}
        >
          {provision.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <RefreshCw className="h-4 w-4" />
          )}
          Provision DNS + SSL
        </Button>
      </div>

      {(domains ?? []).map((d) => {
        const ssl = SSL_STATUS_META[d.ssl_status];
        const dns = DNS_STATUS_META[d.dns_status];
        return (
          <div key={d.id} className="rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <a
                href={`https://${d.full_domain}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 font-mono text-sm text-foreground hover:text-primary"
              >
                {d.full_domain} <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <div className="flex items-center gap-2">
                {d.is_primary && <StatusBadge tone="info" label="Primary" />}
                <StatusBadge tone={dns.tone} label={`DNS ${dns.label}`} pulse={d.dns_status === "active"} />
                <StatusBadge tone={ssl.tone} label={`SSL ${ssl.label}`} pulse={d.ssl_status === "active"} />
              </div>
            </div>
            <div className="mt-4 grid gap-3 rounded-xl bg-background/50 p-4 font-mono text-xs text-muted-foreground sm:grid-cols-3">
              <div>
                <p className="text-foreground/60">Type</p>
                <p className="text-foreground">{d.dns_type || "CNAME"}</p>
              </div>
              <div>
                <p className="text-foreground/60">Name</p>
                <p className="text-foreground">{d.subdomain}</p>
              </div>
              <div>
                <p className="text-foreground/60">Target</p>
                <p className="text-foreground">{d.dns_target ?? DNS_TARGET}</p>
              </div>
            </div>
            {(d.ssl_provisioned_at || d.ssl_expires_at) && (
              <p className="mt-3 text-xs text-muted-foreground">
                {d.ssl_provisioned_at
                  ? `SSL issued ${format(new Date(d.ssl_provisioned_at), "MMM d, yyyy")}`
                  : ""}
                {d.ssl_expires_at
                  ? ` · renews ${format(new Date(d.ssl_expires_at), "MMM d, yyyy")}`
                  : ""}
              </p>
            )}
            <div className="mt-3 flex items-center gap-4">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(d.full_domain);
                  toast.success("Domain copied");
                }}
                className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline"
              >
                <Copy className="h-3 w-3" /> Copy domain
              </button>
              <button
                onClick={() =>
                  refresh.mutate(d.id, {
                    onSuccess: () => toast.success("DNS re-checked & SSL renewed"),
                    onError: (e) =>
                      toast.error(e instanceof Error ? e.message : "Refresh failed"),
                  })
                }
                disabled={refresh.isPending}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <RefreshCw className="h-3 w-3" /> Re-check DNS & renew SSL
              </button>
            </div>
          </div>
        );
      })}
      {(domains ?? []).length === 0 && <EmptyCard icon={ExternalLink} text="No domain assigned." />}
    </div>
  );
}


/* ---------- Settings ---------- */
function SettingsTab({
  project,
  onDeleted,
  del,
}: {
  project: ReturnType<typeof useProject>["data"] & {};
  onDeleted: () => void;
  del: ReturnType<typeof useDeleteProject>;
}) {
  const update = useUpdateProject();
  const [name, setName] = useState(project.name);
  const [branch, setBranch] = useState(project.branch);
  const [autoDeploy, setAutoDeploy] = useState(project.auto_deploy);

  const dirty =
    name !== project.name || branch !== project.branch || autoDeploy !== project.auto_deploy;

  async function save() {
    try {
      await update.mutateAsync({
        id: project.id,
        patch: { name, branch, auto_deploy: autoDeploy },
      });
      toast.success("Settings saved");
    } catch {
      toast.error("Failed to save");
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-semibold text-foreground">General</h3>
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sname">Project name</Label>
            <Input id="sname" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sbranch">Production branch</Label>
            <div className="relative">
              <GitBranch className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="sbranch"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border bg-secondary/30 p-4">
            <div>
              <p className="text-sm font-medium text-foreground">Auto-deploy on push</p>
              <p className="text-xs text-muted-foreground">
                Trigger a build whenever the branch updates.
              </p>
            </div>
            <Switch checked={autoDeploy} onCheckedChange={setAutoDeploy} />
          </div>
          <Button variant="hero" onClick={save} disabled={!dirty || update.isPending}>
            {update.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Save changes
          </Button>
        </div>
      </div>

      <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
        <h3 className="font-semibold text-foreground">Danger zone</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Deleting a project removes its deployments, domain and environment variables.
        </p>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" className="mt-4">
              <Trash2 className="h-4 w-4" /> Delete project
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {project.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                This action cannot be undone. All associated data will be permanently removed.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                onClick={() => del.mutate(project.id, { onSuccess: onDeleted })}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}

function EmptyCard({ icon: Icon, text }: { icon: typeof Rocket; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 py-16 text-center">
      <Icon className="h-6 w-6 text-muted-foreground" />
      <p className="mt-3 text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

/* ---------- One-click rollback ---------- */
function RollbackBanner({ projectId }: { projectId: string }) {
  const { data: deployments } = useDeployments(projectId);
  const rollback = useRollbackToLastGood();
  const list = deployments ?? [];
  const latest = list[0];
  const lastGood = list.find((d) => d.status === "online");

  if (!latest || latest.status !== "failed" || !lastGood) return null;

  return (
    <div className="mt-4 flex flex-col gap-4 rounded-2xl border border-destructive/40 bg-destructive/10 p-5 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-destructive/20 text-destructive">
          <ShieldAlert className="h-5 w-5" />
        </span>
        <div>
          <h3 className="font-semibold text-foreground">Latest build failed</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Restore the last known-good build{" "}
            <span className="font-mono text-xs text-foreground">
              {lastGood.commit_hash?.slice(0, 7) ?? "previous"}
            </span>{" "}
            — {lastGood.commit_message ?? "deployment"}. Your domain, SSL certificate and
            environment variables stay exactly as they are.
          </p>
        </div>
      </div>
      <Button
        variant="hero"
        className="shrink-0"
        disabled={rollback.isPending}
        onClick={() =>
          rollback.mutate(
            { projectId, target: lastGood },
            {
              onSuccess: () => toast.success("Rolling back to the last known-good build"),
              onError: (e) =>
                toast.error(e instanceof Error ? e.message : "Rollback failed"),
            },
          )
        }
      >
        {rollback.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Undo2 className="h-4 w-4" />
        )}
        Roll back
      </Button>
    </div>
  );
}

/* ---------- AI environment checklist ---------- */
function EnvChecklistPanel({ projectId }: { projectId: string }) {
  const checklist = useEnvChecklist();
  const add = useAddEnvVar();
  const result = checklist.data;

  function download() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([result.template], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = ".env.example";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="inline-flex items-center gap-2 font-semibold text-foreground">
            <Sparkles className="h-4 w-4 text-primary" /> AI environment checklist
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Scans your project files and framework for the variables this app needs, with warnings
            for missing or risky secrets.
          </p>
        </div>
        <Button
          variant="hero"
          disabled={checklist.isPending}
          onClick={() =>
            checklist.mutate(projectId, {
              onError: (e) =>
                toast.error(e instanceof Error ? e.message : "Could not analyse this project"),
            })
          }
        >
          {checklist.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Sparkles className="h-4 w-4" />
          )}
          {result ? "Re-analyse" : "Generate checklist"}
        </Button>
      </div>

      {result && (
        <div className="mt-5 space-y-4">
          {result.warnings.length > 0 && (
            <ul className="space-y-2 rounded-xl border border-warning/40 bg-warning/10 p-4">
              {result.warnings.map((w) => (
                <li key={w} className="flex items-start gap-2 text-sm text-foreground">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                  {w}
                </li>
              ))}
            </ul>
          )}

          <div className="overflow-hidden rounded-xl border border-border bg-card divide-y divide-border">
            {result.items.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                No environment variables appear to be required.
              </p>
            )}
            {result.items.map((item) => (
              <div key={item.key} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 font-mono text-sm text-foreground">
                    {item.key}
                    {item.present ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                    ) : (
                      <StatusBadge
                        tone={item.required ? "danger" : "info"}
                        label={item.required ? "Missing" : "Optional"}
                      />
                    )}
                    {item.secret && <StatusBadge tone="warning" label="Secret" />}
                  </p>
                  <p className="text-xs text-muted-foreground">{item.why}</p>
                </div>
                {!item.present && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={add.isPending}
                    onClick={() =>
                      add.mutate(
                        {
                          project_id: projectId,
                          key: item.key,
                          value: item.example,
                          target: "production" as EnvTarget,
                        },
                        {
                          onSuccess: () =>
                            toast.success(`${item.key} added — replace the placeholder value`),
                          onError: () => toast.error("Could not add that variable"),
                        },
                      )
                    }
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </Button>
                )}
              </div>
            ))}
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-foreground">Sample .env</h4>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(result.template);
                    toast.success("Template copied");
                  }}
                >
                  <Copy className="h-3.5 w-3.5" /> Copy
                </Button>
                <Button variant="outline" size="sm" onClick={download}>
                  <Download className="h-3.5 w-3.5" /> Download
                </Button>
              </div>
            </div>
            <pre className="max-h-64 overflow-auto rounded-xl border border-border bg-secondary/40 p-4 font-mono text-xs text-muted-foreground">
              {result.template}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

function SetupBuildButton({ projectId }: { projectId: string }) {
  const run = useServerFn(setupGithubBuild);
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const r = await run({ data: { projectId } });
          toast.success("Build workflow added. GitHub is building your app — redeploy once it finishes.", {
            action: { label: "View build", onClick: () => window.open(r.actionsUrl, "_blank") },
          });
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Could not set up the build");
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Code2 className="h-4 w-4" />}
      Set up GitHub build
    </Button>
  );
}
