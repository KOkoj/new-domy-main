-- Inquiry inbox: status, preferred call time and the thread history.
-- Idempotent. Run after db/upgrade-inquiries.sql. Keeps all existing data.

-- The legacy flag may be missing on older databases; it is still written
-- by the app for backwards compatibility.
ALTER TABLE public.inquiries
  ADD COLUMN IF NOT EXISTS responded BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.inquiries
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'new';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'inquiries_status_check'
  ) THEN
    ALTER TABLE public.inquiries
      ADD CONSTRAINT inquiries_status_check
      CHECK (status IN ('new', 'replied', 'scheduled', 'closed', 'spam'));
  END IF;
END $$;

ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS preferred_date TEXT;
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS preferred_time TEXT;
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS preferred_timezone TEXT;
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS status_changed_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE public.inquiries ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMP WITH TIME ZONE;

-- Take over the legacy flag once: answered inquiries become "replied".
UPDATE public.inquiries
SET status = 'replied'
WHERE responded = true AND status = 'new';

UPDATE public.inquiries
SET last_activity_at = COALESCE(last_activity_at, "createdAt", now())
WHERE last_activity_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_inquiries_status ON public.inquiries(status);

-- Thread history: the incoming form message, replies sent from the admin,
-- internal notes and events such as "replied outside the admin".
CREATE TABLE IF NOT EXISTS public.inquiry_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id UUID NOT NULL REFERENCES public.inquiries(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('in', 'out', 'note', 'event')),
  channel TEXT NOT NULL DEFAULT 'web' CHECK (channel IN ('web', 'email', 'zone', 'manual')),
  event_type TEXT,
  author_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  author_email TEXT,
  from_email TEXT,
  to_email TEXT,
  bcc_email TEXT,
  subject TEXT,
  body_text TEXT NOT NULL DEFAULT '',
  provider TEXT,
  provider_id TEXT,
  delivery_status TEXT CHECK (delivery_status IS NULL OR delivery_status IN ('sent', 'failed', 'simulated')),
  delivery_error TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inquiry_messages_inquiry
  ON public.inquiry_messages(inquiry_id, created_at);

-- Backfill the original form message once per inquiry.
INSERT INTO public.inquiry_messages (inquiry_id, direction, channel, from_email, body_text, created_at)
SELECT i.id, 'in', 'web', i.email, COALESCE(i.message, ''), COALESCE(i."createdAt", now())
FROM public.inquiries i
WHERE NOT EXISTS (
  SELECT 1 FROM public.inquiry_messages m
  WHERE m.inquiry_id = i.id AND m.direction = 'in' AND m.channel = 'web'
);

ALTER TABLE public.inquiry_messages ENABLE ROW LEVEL SECURITY;

-- Intentionally no anon/authenticated policies. Access only through server
-- API routes using SUPABASE_SERVICE_ROLE_KEY.
REVOKE ALL ON TABLE public.inquiry_messages FROM anon, authenticated;

COMMENT ON TABLE public.inquiry_messages IS 'Inquiry thread: incoming form message, replies, notes and events';
COMMENT ON COLUMN public.inquiries.status IS 'new | replied | scheduled | closed | spam (responded is kept in sync for compatibility)';

NOTIFY pgrst, 'reload schema';
