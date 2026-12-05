# Project memory

## Product intent & audience

- Dwaar: real-estate sales CRM (Indian market) — leads, pipeline, client 360, follow-ups, inventory, visits/bookings, commissions, reports, call intelligence.
- End users: sales reps (work from phones), managers, admins; UI must suit all-day use.
- Call intelligence is the differentiator: telephony webhook → recording → Whisper transcription (Hindi/English/Hinglish/Bengali) → LLM extraction (strict JSON, no invented facts, timestamps required) → timeline + follow-ups. Recording must never be lost; failures surface as "needs attention".
- Security is non-negotiable: RLS on all tables, RBAC (Admin/Manager/Sales Rep/Viewer), private storage + encrypted recordings, audit log, DPDP-aligned consent/retention.

## Brand personality & voice

- "Private wealth office" mood: calm, quiet, confident, luxurious — never loud or cluttered.

## Visual design & UX direction

- Dark default + light theme. Palette: obsidian #0B0B0F bg, graphite #15161B surfaces, champagne gold #C9A961 single accent, ivory #F4EFE6 text, muted #9A968C secondary, hairline borders rgba(201,169,97,0.18); desaturated semantic colors.
- Type: Cormorant Garamond or Playfair Display for headings/numbers; Inter for UI; uppercase letter-spaced labels.
- Layout: slim collapsible sidebar, Cmd/Ctrl+K command palette, roomy cards (16–24px radius), subtle depth, no heavy shadows.
- Motion: Framer Motion 150–250ms ease-out; Kanban drag, animated counters; respect prefers-reduced-motion.
- Build design tokens + reusable components (Card, StatTile, StageBadge, TimelineItem, SummaryCard, EmptyState) before screens.
- Key screens first: Dashboard, Pipeline Kanban, Client 360, Call detail (audio synced to transcript), Inventory grid, Reports.
- Mobile-first Today view; every list needs empty/loading(skeleton)/error states; AA contrast, gold focus rings, keyboard navigable.

## Decisions, constraints & rationale

- Workspace is a bare Vite + React + TS + Tailwind starter; no existing Dwaar code. Proposed substitution (pending user confirmation): Vite React frontend + Supabase (Auth/Storage/Realtime/RLS) + Supabase Edge Functions replacing FastAPI/Celery, TypeScript provider adapters kept contract-compatible so a Python/FastAPI/faster-whisper worker can be swapped in later.
- Adapter interfaces defined for telephony, STT, and LLM (LLM fallback chain: Gemini Flash → Groq → OpenRouter) so providers are swappable.
- Original locked stack (Next.js App Router + FastAPI + SQLAlchemy/Alembic + Celery/Arq + faster-whisper, deploy on Vercel/Railway/Supabase) is the target for production if the substitution is rejected.
- Working agreement: small phases, plan up front, exact file paths, surgical edits for existing files, full files for new ones, .env.example, per-phase test checklist, pytest for call pipeline/permissions, max one question per phase, no unrequested features or fake-finished stubs.

## Open questions & assumptions

- Awaiting user yes/no on the Vite + Supabase stack substitution (the one blocking question).
- Telephony provider not chosen yet (Exotel vs MyOperator vs Knowlarity); no live credentials — pipeline will be tested with fixtures.
- Whisper model choice (large-v3 vs distil) undecided; Hinglish transcription quality is a risk.
- Kanban drag-drop keyboard accessibility flagged as the trickiest UI piece.