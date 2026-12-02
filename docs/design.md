# Article 15 — Frontend Design System

Single source of truth for the Article 15 web application UI.

## Aesthetic Direction

- **Domain:** European GDPR Privacy Operations Desk (legal-ops workstation for handling Article 15 Data Subject Access Requests).
- **Visual character:** Editorial archival paper and ink, paired with high-density operational precision (Linear / Stripe Dashboard discipline). Calm, authoritative, scannable.
- **Hard bans (anti-slop rules):**
  - No purple or indigo gradients, glowing backgrounds, or decorative vector blobs.
  - No centered SaaS hero banners or 3-column marketing feature grids.
  - No permanent full-width yellow warning banners across every page.
  - No nested cards inside cards ("card-ception"); use `1px` hairlines and split panes.
  - No `transition: all`; use explicit `transition-colors duration-150`.

## Color Tokens (OKLCH)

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

- **Display / case headings:** `Newsreader` (serif) for case titles and editorial section headings.
- **Interface & body:** `IBM Plex Sans` for UI labels, navigation, tables, and prose.
- **Data & code:** `IBM Plex Mono` with `font-variant-numeric: tabular-nums` for case IDs, timestamps, costs, token counts, tool names, and SHA-256 pack hashes.

## Information Architecture

Three top-level views, desk-first:

1. **Desk (`/`)** — Split-pane privacy operations workspace:
   - Left rail: Incoming DSAR Queue (curated standard + adversarial requests, filterable, plus custom request composer and recent session runs).
   - Main pane: Case Workbench (incoming request preview, live 6-stage pipeline stepper, inline guard interceptions, tabbed Review & Reply / Records & Redactions / Guard Log / Audit Trail, and human sign-off bar with PDF/JSON/MD download).
2. **Guard Proof (`/proof`)** — Scannable empirical evidence: E2 guards-off vs. guards-on comparison, interactive guard refusal diff inspector, and E1/E3 evaluation tables.
3. **Runs & System (`/runs`)** — Session history, OTel trace viewer (`/runs/:id/trace`), BYOK key controls, and live runtime/spend-cap status.

Legacy routes (`/try`, `/break`, `/story`, `/evals`, `/system`) redirect or alias cleanly so existing links remain valid.
