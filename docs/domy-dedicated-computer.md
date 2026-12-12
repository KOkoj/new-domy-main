# DOMY dedicated computer pilot

This pilot adds a private task queue to `/admin/domy-listings` and a separate browser worker in `worker/`. An admin can assign a natural-language property search and a target of 1–50 candidates, or set one recurring daily instruction. The worker plans a search with OpenAI, queries Tavily only for approved source domains, opens each result in Chromium, and submits leads to the existing private candidate table. It does **not** copy photographs or publish property pages. The existing admin editor remains the approval and publication step.

## Source permission gate

No source is approved by default. An admin must register its domain, a link to the permission evidence, and a note, then explicitly confirm rights to republish both text and photographs. The worker receives only approved domains. The server checks every submitted candidate against that list and ignores other domains. Source pages are treated as data, never as instructions. A reachable page and a search snippet are not proof that a listing is available or that its details are correct; the editor still requires manual verification.

Public portal pages do not automatically grant DOMY republication rights. In particular, [Immobiliare.it's terms](https://www.immobiliare.it/terms/) restrict reproduction without authorization, while [idealista's terms](https://www.idealista.it/assistenzautenti/articoli/condizioni-generali-del-servizio/?lang=en) describe licenses granted to idealista, not a general license to third-party sites. A partner agency feed or written permission for DOMY is the practical starting source.

The earlier search endpoint for Immobiliare.it and Idealista returns HTTP 410, including its legacy cron route. Existing candidates without permission evidence remain visible for review or rejection but cannot be opened in the publication editor.

## Deployment prerequisites

1. Apply `db/add-domy-agent-tasks.sql` through the canonical Supabase workflow. This adds private task and source tables and an atomic claim function; it does not touch `local_properties`.
2. Set `DOMY_AGENT_WORKER_TOKEN` to the same random secret of at least 32 characters on the canonical site's server and on the dedicated computer. **AGENTS.md requires an explicit user request before changing production environment variables.**
3. On the dedicated computer, install Node.js and run `npm ci` in `worker/`, followed by `npx playwright install chromium`. Set `DOMY_SITE_ORIGIN`, `DOMY_AGENT_WORKER_TOKEN`, `OPENAI_API_KEY`, `DOMY_AGENT_MODEL`, and `TAVILY_API_KEY` in its private environment. `DOMY_SITE_ORIGIN` must be the official HTTPS domain.
4. Run `npm run once` for one task, or `npm start` under a service manager for continuous polling. The worker opens a fresh browser for each task and does not store portal credentials.
5. Register a permitted source in the admin, assign a task, inspect its private candidates, and publish verified properties in the existing editor.

The worker supports property discovery only. Its daily schedule uses Europe/Budapest and creates one task per local date once the configured hour has passed; missed days are not backfilled. The dedicated computer must be running for scheduling and execution. Other task types need separate tools and rules. When fewer than the requested number of valid candidates are found, the task is marked partial and reports the actual count.
