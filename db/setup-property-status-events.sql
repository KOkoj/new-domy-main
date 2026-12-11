-- Audit log of property status changes (admin, availability check, import).
-- Idempotent. Run after db/setup-local-properties-table.sql.

CREATE TABLE IF NOT EXISTS public.property_status_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_slug TEXT NOT NULL,
  property_id TEXT,
  from_status TEXT,
  to_status TEXT NOT NULL
    CHECK (to_status IN ('available', 'reserved', 'sold', 'withdrawn', 'draft')),
  reason TEXT,
  source TEXT NOT NULL CHECK (source IN ('admin', 'kontrola', 'import')),
  actor TEXT,
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  availability_import_id UUID,
  immo_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_property_status_events_slug
  ON public.property_status_events(property_slug, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_property_status_events_source
  ON public.property_status_events(source, created_at DESC);

ALTER TABLE public.property_status_events ENABLE ROW LEVEL SECURITY;

-- Intentionally no anon/authenticated policies. Access only through server
-- API routes using SUPABASE_SERVICE_ROLE_KEY.
REVOKE ALL ON TABLE public.property_status_events FROM anon, authenticated;

COMMENT ON TABLE public.property_status_events IS 'Who changed a property status, when and why';

NOTIFY pgrst, 'reload schema';
