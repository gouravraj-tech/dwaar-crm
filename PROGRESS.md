# Dwaar CRM progress

## Phase 7 — Call intelligence API

- Added a Python FastAPI service under `api/` that uses the existing Supabase schema and private `call-recordings` bucket; the existing sample audio remains untouched.
- Added shared-secret webhook verification, an idempotent `fake` telephony adapter, an explicitly incomplete `generic` adapter, API retry authentication, development simulation, a polling worker, STT/LLM provider interfaces, call summary validation, and CRM activity/task write-back.
- Added provider configuration and setup documentation. `leads.phone` follows the frontend's `+91` ten-digit format for Indian caller numbers, with matching by the last ten digits.
- Made LLM models configurable and enabled call summary fallback after any provider error.
- Created `api/.venv` with Python 3.12.16, installed pinned requirements, and verified all 10 API tests pass. Python compile check passed.

## Phase 5 — Follow-ups + Today

- Implemented the Today view at `/tasks` with Overdue, Today, and next-seven-days sections, a sticky summary strip, loading/error states, and a gold Today count in the sidebar.
- Added task creation from Today and Client 360 with searchable lead selection, channel/title/date validation, and quick due-time chips.
- Added completion with activity logging and next-follow-up scheduling, snooze options, task editing, and soft deletion.
- Added call, WhatsApp, and email links with corresponding activity entries; WhatsApp links normalize ten-digit Indian numbers with country code 91.
- Kept `leads.next_follow_up` synchronized from active tasks after create, complete, snooze, and delete. Task and lead updates set `updated_at` explicitly, and failed writes surface an error and roll back task changes where possible.
- Updated page motion to honor `prefers-reduced-motion`.
- Verification: `npm run typecheck` passed. `npm run lint` passed with five pre-existing warnings in `CommandPalette.tsx`, `StageBadge.tsx`, and `theme.tsx`.

## Phase 6 — Inventory

- Implemented Projects, Builders, and Units tabs at `/inventory` with search/filtering, status and availability controls, summary counts, loading skeletons, retryable errors, and empty-state actions.
- Added builder and project CRUD with soft deletion, unique-builder feedback, project price validation, project details, unit CRUD/duplicate checks, bulk unit generation, and price-list copy/export.
- Added one shared pure project matching scorer for Client 360 and project details. Matching writes project interest and a system activity with rollback on activity-write failure.
- Checked repository migrations and the configured Supabase Storage bucket list; there are no buckets. Added private signed brochure link handling and the no-bucket message; upload remains hidden until a private bucket exists.
- No database schema or package changes.
- Verification: `npm run typecheck` passed. `npm run lint` passed with five pre-existing warnings in `CommandPalette.tsx`, `StageBadge.tsx`, and `theme.tsx`.
- Known issue: The configured Supabase project has no Storage buckets. Create a private `project-brochures` bucket before enabling PDF upload.
