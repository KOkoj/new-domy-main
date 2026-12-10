# DOMY listing discovery

DOMY searches Immobiliare.it and Idealista daily at 06:00 UTC for direct listing URLs in Toscana, Lazio, Abruzzo, Campania and Puglia. The admin can select regions and set an individual maximum budget and Italian-language property characteristics for each region at `/admin/domy-listings`. Every region starts with the previously agreed 160,000 EUR budget and an empty characteristics field until the admin supplies it. DOMY aims to queue at most one new candidate per selected region per run; if none meets the known budget or no usable URL is found, the dashboard records `no_match` instead of inventing a listing. The dashboard shows each region's daily result, search errors, and private candidates. The admin can also run a search immediately.

Search results are **leads**, not publication-ready facts. The region and characteristics in a search query are not proof that the property matches them; an administrator must verify them on the source. The price inferred from a search snippet may also be wrong, so DOMY only queues results with a stated price within that region's configured budget. The agent checks each direct URL; `403`, `429`, captcha and network errors remain unverified. A `404`, `410`, removed listing or redirect away from the original listing is discarded. Many portal pages block server-side retrieval, so full descriptions and photographs cannot reliably be prepared automatically. The editor starts with the original title, possible price and source URL; the remaining fields must be verified and completed by an administrator. Saving the completed listing is the administrator's publication decision.

## Production setup

1. Apply `db/setup-domy-listing-agent.sql` through the canonical project's database migration/admin workflow. Do not seed or replace the existing `local_properties` table.
2. Ensure `TAVILY_API_KEY` and `CRON_SECRET` are present in the canonical Vercel project. Production environment changes require an explicit request under `AGENTS.md`.
3. Merge the reviewed PR through `master`; the existing GitHub integration deploys the daily Vercel Cron route at 06:00 UTC.
4. Open `/admin/domy-listings`, verify that the search engine is configured, run a manual search, and inspect its run record and candidate URLs.
5. To publish, open a candidate in the admin editor, verify the live original listing, complete all three language descriptions and other fields, upload photographs, then tick the verification checkbox and click **Conferma e pubblica**.

Candidate tables have RLS enabled and no `anon`/`authenticated` access. Only the server service role reads them after admin authentication. The cron requires `CRON_SECRET`; candidates are never included in the public property inventory before an administrator publishes them.
