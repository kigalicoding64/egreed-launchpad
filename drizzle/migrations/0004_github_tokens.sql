CREATE TABLE IF NOT EXISTS public.github_tokens (
  connection_id uuid PRIMARY KEY REFERENCES public.github_connections(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  access_token text NOT NULL,
  scopes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.github_tokens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.github_tokens FROM anon, authenticated;
GRANT ALL ON public.github_tokens TO service_role;
COMMENT ON TABLE public.github_tokens IS 'GitHub access tokens; server-only (service role). No client policies by design.';
