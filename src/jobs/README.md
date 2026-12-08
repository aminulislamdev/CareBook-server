# Background Jobs

Planned workers:

- `approval-expiry.job.ts` - expire pending requests and release slots.
- `notification-dispatch.job.ts` - process the transactional outbox.
- `cleanup.job.ts` - expired sessions and processed outbox entries.

No job is implemented yet. The worker runtime and scheduler are unresolved (see `UD-01`, `UD-05` in `docs/00-project-context.md`).
