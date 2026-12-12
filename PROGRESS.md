# Dwaar CRM progress

## Phase 5 — Follow-ups + Today

- Implemented the Today view at `/tasks` with Overdue, Today, and next-seven-days sections, a sticky summary strip, loading/error states, and a gold Today count in the sidebar.
- Added task creation from Today and Client 360 with searchable lead selection, channel/title/date validation, and quick due-time chips.
- Added completion with activity logging and next-follow-up scheduling, snooze options, task editing, and soft deletion.
- Added call, WhatsApp, and email links with corresponding activity entries; WhatsApp links normalize ten-digit Indian numbers with country code 91.
- Kept `leads.next_follow_up` synchronized from active tasks after create, complete, snooze, and delete. Task and lead updates set `updated_at` explicitly, and failed writes surface an error and roll back task changes where possible.
- Updated page motion to honor `prefers-reduced-motion`.
- Verification: `npm run typecheck` passed. `npm run lint` passed with five pre-existing warnings in `CommandPalette.tsx`, `StageBadge.tsx`, and `theme.tsx`.
