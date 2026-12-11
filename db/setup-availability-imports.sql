-- Imports of the Immobiliare availability check (push endpoint or manual
-- upload) and the latest known state of every checked listing.
-- Idempotent. Run together with db/setup-property-status-events.sql.

CREATE TABLE IF NOT EXISTS public.availability_imports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  received_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  -- Report time from the check output; older reports than the newest
  -- accepted one are rejected.
  reported_at TIMESTAMP WITH TIME ZONE,
  origin TEXT NOT NULL CHECK (origin IN ('push', 'upload')),
  payload_kind TEXT CHECK (payload_kind IS NULL OR payload_kind IN ('report', 'state')),
  status TEXT NOT NULL CHECK (status IN ('ok', 'suspicious', 'applied', 'rejected')),
  status_reason TEXT,
  summary_cs TEXT,
  problems JSONB NOT NULL DEFAULT '[]'::jsonb,
  counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Planned marks: [{ slug, immoId, title, since }]
  to_mark JSONB NOT NULL DEFAULT '[]'::jsonb,
  marked_count INTEGER NOT NULL DEFAULT 0,
  held JSONB NOT NULL DEFAULT '[]'::jsonb,
  unmatched_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  back_live JSONB NOT NULL DEFAULT '[]'::jsonb,
  applied_at TIMESTAMP WITH TIME ZONE,
  applied_by TEXT,
  uploaded_by TEXT,
  raw JSONB
);

CREATE INDEX IF NOT EXISTS idx_availability_imports_received
  ON public.availability_imports(received_at DESC);
CREATE INDEX IF NOT EXISTS idx_availability_imports_reported
  ON public.availability_imports(reported_at DESC)
  WHERE status IN ('ok', 'suspicious', 'applied');

CREATE TABLE IF NOT EXISTS public.availability_findings (
  immo_id TEXT PRIMARY KEY,
  property_slug TEXT,
  name TEXT,
  city TEXT,
  check_status TEXT NOT NULL
    CHECK (check_status IN ('live', 'pending_removed', 'removed', 'unchecked', 'not_removed')),
  confirmed_removed_at TIMESTAMP WITH TIME ZONE,
  back_live_at TIMESTAMP WITH TIME ZONE,
  -- Last import that saw the listing as not removed. Releases the hold that
  -- protects a manual "back to offer" from being marked sold again.
  last_not_removed_at TIMESTAMP WITH TIME ZONE,
  last_import_id UUID REFERENCES public.availability_imports(id) ON DELETE SET NULL,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_availability_findings_slug
  ON public.availability_findings(property_slug);

ALTER TABLE public.availability_imports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability_findings ENABLE ROW LEVEL SECURITY;

-- Intentionally no anon/authenticated policies. Access only through server
-- API routes using SUPABASE_SERVICE_ROLE_KEY.
REVOKE ALL ON TABLE public.availability_imports FROM anon, authenticated;
REVOKE ALL ON TABLE public.availability_findings FROM anon, authenticated;

COMMENT ON TABLE public.availability_imports IS 'Received availability check reports (push or upload)';
COMMENT ON TABLE public.availability_findings IS 'Latest known state of each checked Immobiliare listing';

NOTIFY pgrst, 'reload schema';
