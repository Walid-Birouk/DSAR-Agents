# Changelog

All notable changes to this project are documented in this file.

## Unreleased

### Core & Policy Engine
- Deterministic case state machine with policy-as-code enforcement (`policy.yaml`, `policy-v2.yaml`) and automated policy linter.
- Subject-scoped read-only MCP servers for CRM, Orders, Helpdesk, and Web Logs using control-plane-injected HMAC case tokens.
- Deterministic redaction resolver and verifier blocking third-party emails, French phone numbers, foreign order numbers, and policy-specified staff names.
- Code-generated GDPR Article 12(4) refusal letters and cryptographically signed human approval gates bound to the SHA-256 pack hash, with PDF export.
- Human-handoff workflow (`NEEDS_HUMAN`) supporting Art. 12(4) refusal drafting, Art. 12(3) deadline extensions, and manual closure with audit trail notes.
- Resilience layer with exponential backoff, jitter, per-provider and per-server circuit breakers (`max_retries=0` on underlying HTTP clients), provider fallback, SQLite checkpoints, and case leases.
- Deterministic temperature control (`T=0.0` default when thinking mode is disabled) and hardened case-insensitive untrusted-context delimiter escaping.

### Evaluation & Observability
- 160-case synthetic benchmark with exact ground-truth graders, hard safety gates, 8 deliberately broken desk variants, and record/replay cassettes.
- Human-calibrated LLM letter judge with rubric hash and temperature provenance tracking.
- Paired bootstrap 95% confidence intervals in experiment comparisons (E1, E2, E3, E4), including live DeepSeek V4.1 Flash and Mistral EU (`mistral-small-2603`) runs.
- PII-free OpenTelemetry tracing and Prometheus metrics with keyed HMAC identifiers and attribute scrubbing.

### Web Application & Deployment
- Desk-first Privacy Operations UI (React, TypeScript, Tailwind CSS) with incoming DSAR queue, selectable `single` vs. `team` topology with inline benchmark stats, live pipeline stepper, inline redaction highlighting, Guard Proof inspector, and OpenTelemetry trace viewer.
- Self-hosted typography (`@fontsource/newsreader`, `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono`) for strict `default-src 'self'` CSP compliance.
- Production Dockerfile (`${PORT:-8000}`), Render Blueprint (`render.yaml`), Docker Compose + Caddy configuration, and Vercel static frontend configuration.
