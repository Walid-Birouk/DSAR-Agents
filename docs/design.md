# Frontend design system

Design specification for the Article 15 web application (`frontend/`).

## Visual direction

The interface is modeled after a European GDPR privacy operations desk rather than a generic SaaS landing page. Surfaces use warm alabaster paper and crisp white panels separated by `1px` hairlines, with charcoal ink and a single deep forest green accent.

Layout and styling constraints:
- No purple or indigo gradients, background glows, or decorative vector blobs.
- No centered hero banners or 3-column feature grids.
- No permanent top-of-page warning banners; the fictional sandbox notice sits in the header pill and footer.
- No nested bordered cards inside cards; use split panes and `1px` dividers.
- No `transition: all`; use explicit `transition-colors duration-150`.

## Color tokens (OKLCH)

| Role | Token | Value |
|---|---|---|
| Canvas | `--surface-canvas` | `oklch(0.985 0.004 85)` (`#faf9f6`) |
| Panel | `--surface-panel` | `oklch(1 0 0)` (`#ffffff`) |
| Subtle surface | `--surface-subtle` | `oklch(0.96 0.006 85)` (`#f3f1ec`) |
| Hairline border | `--border-hairline` | `oklch(0.90 0.008 85)` (`#e5e2dc`) |
| Primary ink | `--ink-primary` | `oklch(0.18 0.01 260)` (`#16181d`) |
| Secondary ink | `--ink-secondary` | `oklch(0.42 0.012 260)` (`#555966`) |
| Muted ink | `--ink-muted` | `oklch(0.55 0.01 260)` (`#747885`) |
| Primary accent | `--accent-forest` | `oklch(0.36 0.08 162)` (`#155e4b`) |
| Semantic: ok / approved | `--status-ok` | `#157347` (tint `#ecfdf5`) |
| Semantic: guard refused / leak | `--status-danger` | `#b42318` (tint `#fef3f2`) |
| Semantic: human decision / flag | `--status-warn` | `#9a5b13` (tint `#fffbeb`) |

## Typography

All three families are self-hosted via `@fontsource/*` so the strict `default-src 'self'` CSP holds with zero third-party font requests:

- `Newsreader` (500, 600) for case titles and section headings.
- `IBM Plex Sans` (400, 500, 600) for interface labels, tables, and body text.
- `IBM Plex Mono` (400, 500) with `font-variant-numeric: tabular-nums` for case IDs, timestamps, costs, token counts, tool names, and SHA-256 pack hashes.

## Information architecture

Three top-level views:

1. **Desk (`/`)**: Split-pane workspace. The left rail holds the incoming DSAR queue (filterable by all, attacks, standard, and session runs) plus a custom request composer. The main pane holds the request preview, single vs. 7-agent topology selector with live E1/E4 benchmark stats, 6-stage pipeline stepper, inline redaction highlighting, guard refusal log, audit trail, and human sign-off / `NEEDS_HUMAN` handoff controls.
2. **Guard Proof (`/proof`)**: Four-metric KPI bar, interactive guard refusal inspector (`Model attempted` vs. `Code refused`), E2 guards-off vs. guards-on comparison table, and E1/E4 DeepSeek vs. Mistral EU benchmark tables.
3. **Runs & System (`/runs`)**: Session run history, OpenTelemetry span waterfall (`/runs/:id/trace`), BYOK key controls, and runtime spend-cap metrics.

Legacy paths (`/try`, `/break`, `/story`, `/evals`, `/system`) redirect to their current equivalents.
