CREATE TABLE public.published_builds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  user_id uuid NOT NULL,
  deployment_id uuid,
  path text NOT NULL DEFAULT '/',
  html text NOT NULL,
  commit_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, path)
);
GRANT SELECT ON public.published_builds TO authenticated;
GRANT ALL ON public.published_builds TO service_role;
ALTER TABLE public.published_builds ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their builds" ON public.published_builds FOR SELECT TO authenticated USING (user_id = auth.uid());