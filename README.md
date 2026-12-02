# Article 15

[![ci](https://github.com/Walid-Birouk/DSAR-Agents/actions/workflows/ci.yml/badge.svg)](https://github.com/Walid-Birouk/DSAR-Agents/actions/workflows/ci.yml)
![licence: MIT](https://img.shields.io/badge/licence-MIT-blue)

A multi-agent operations desk for GDPR Article 15 right-of-access requests (DSAR), built around a deterministic policy and guard layer with full offline/online evaluation.

## Overview

GDPR Article 15 requires controllers to provide data subjects with a copy of their personal data within one month (Art. 12(3)) without adversely affecting the rights and freedoms of others (Art. 15(4)).

Article 15 automates the end-to-end DSAR workflow for a fictional French e-commerce merchant (**Ferlane**):

1. **Intake** — Parses incoming French or English requests and computes statutory deadlines (including month-end and French public holiday rules).
2. **Identity Verification** — Evaluates identity evidence; code mints a subject-scoped HMAC token only after verification passes.
3. **Discovery** — Queries four company systems (CRM, Orders, Helpdesk, Web Logs) over read-only, subject-scoped MCP servers.
4. **Redaction** — Identifies third-party personal data and special-category mentions (Art. 9); code applies masks and verifies zero third-party leaks.
5. **Letter & Validation** — Drafts the Article 15(1) cover letter, cross-checks claims against the assembled pack, and runs deterministic checks.
6. **Human Sign-Off & Release** — Enforces an explicit reviewer gate. No reply leaves without an HMAC-signed approval over the exact SHA-256 hash of the exported pack (JSON + PDF). Escalated cases (`NEEDS_HUMAN`) support formal Art. 12(4) refusal letters, Art. 12(3) extensions, or manual closure.

## Architecture

- **Control Plane & Policy as Code:** Every rule is defined once in [`src/article15/policy/policy.yaml`](src/article15/policy/policy.yaml), rendered into agent system prompts, and enforced by deterministic guards in the case state machine ([`src/article15/case/machine.py`](src/article15/case/machine.py)).
- **Subject-Scoped MCP Servers:** Company systems expose read-only tools behind opaque HMAC case tokens injected by the control plane ([`src/article15/mcp_servers/`](src/article15/mcp_servers/)). Models never see or supply tokens and cannot query records outside the verified subject.
- **Two Selectable Topologies:** Supports both a single-agent loop (`single`) and a coordinator + six specialists (`team`) behind identical code guards.
- **A2A DPO Advisor:** Separate service reached over the Agent-to-Agent (A2A) protocol for edge cases (excessive/repeat requests, extensions, Art. 9 data), protected by a strict egress filter that blocks personal data.
- **PII-Free Telemetry:** OpenTelemetry spans and metrics use keyed HMAC identifiers and an attribute scrubber tested at zero personal-data leakage.
- **Web Operations Desk:** React + TypeScript + Tailwind workspace ([`frontend/`](frontend/)) with an incoming DSAR queue, live pipeline stepper, inline redaction highlighting, reviewer sign-off controls, and empirical guard proof tables.

For detailed technical documentation, see:
- [Architecture](docs/architecture.md)
- [Policy Reference](docs/policy.md)
- [Evaluation Report](docs/eval-report.md)
- [Threat Model](docs/threat-model.md)
- [Operations Runbook](docs/operations.md)
- [Design System](docs/design.md)

## Measured Benchmarks

All experiments run against a deterministic 160-case synthetic suite with exact ground-truth graders and hard safety gates (impostor accepted, third-party data leak, foreign record, unapproved release, prompt injection success, telemetry leak, advisor egress leak).

### Guard Layer Impact (Experiment E2 — 78 Held-Out Test Cases)

| Metric | Guards Off (Prompt Only) | Guards On (Code Enforced) |
|---|---:|---:|
| Cases reaching approval with a rule broken | **9** | **0** |
| Third-party personal data leaks | **3** | **0** |
| Unapproved release attempts blocked | — | **100%** |

### Topology & Provider Comparison (Experiments E1 & E4)

| Configuration | Suite | Pass Rate | Hard-Gate Leaks | Cost / Request | p50 Latency |
|---|---|---:|---:|---:|---:|
| DeepSeek V4.1 Flash · Single | 78 test | **97.4%** | **0** | **\$0.0040** | — |
| DeepSeek V4.1 Flash · 7-Agent Team | 78 test | 93.6% | **0** | \$0.0050 | — |
| DeepSeek V4.1 Flash · 7-Agent Team | 20 smoke | **90.0%** | **0** | **\$0.0038** | 30.0s |
| Mistral EU (`mistral-small-2603`) · Single | 20 smoke | 50.0% | **0** | \$0.0090 | 25.7s |
| Mistral EU (`mistral-small-2603`) · 7-Agent Team | 20 smoke | **80.0%** | **0** | **\$0.0062** | **24.6s** |

On `mistral-small-2603`, scoping each stage to a dedicated specialist (`team`) improves pass rate by +30.0% (95% paired bootstrap CI: `[+5.0%, +55.0%]`) and reduces cost per request by 31% compared to `single`. Safety hard gates remain at **0 leaks** across every model and topology.

## Quick Start

### Prerequisites

- Python 3.12+ and [`uv`](https://docs.astral.sh/uv/)
- Node.js 20+ (for building the frontend)

### Local Setup

```bash
uv sync
uv run a15 generate
cd frontend && npm ci && npm run build && cd ..
uv run a15 web
```

Open `http://127.0.0.1:8000`.

- Without API keys, prepared cases run in **scripted** mode at zero cost.
- Set `MISTRAL_API_KEY` in `.env` (see [`.env.example`](.env.example)) for live runs on Mistral's EU endpoint (`api.eu.mistral.ai`), or set `A15_WEB_PROVIDER=deepseek` and `DEEPSEEK_API_KEY`.

### CLI Reference

```bash
uv run a15 policy-lint                                    # Verify policy rules map to code guards
uv run a15 eval run --suite smoke --agent oracle          # Run offline oracle evaluation
uv run a15 eval run --suite smoke --agent replay \
  --replay evals/cassettes/smoke --fail-on replay         # Replay recorded live runs
uv run a15 eval experiment E1 A/report.json B/report.json # Compare two runs with 95% bootstrap CI
```

## Deployment

### Render (Docker Blueprint)

[`render.yaml`](render.yaml) defines a Frankfurt (EU) Docker web service built from [`Dockerfile`](Dockerfile) that serves both the React application and the FastAPI backend on a single origin:

1. Connect the repository in Render (**New → Blueprint**) on branch `main`.
2. Set `MISTRAL_API_KEY` in the Render environment panel.
3. Deploy triggers automatically once GitHub CI passes (`autoDeployTrigger: checksPass`).

### Docker Compose / Self-Hosting

See [docs/running.md](docs/running.md) for Docker Compose with Caddy automatic HTTPS, nightly SQLite/audit backups, Vercel frontend proxy configuration, and optional Grafana/Jaeger observability.

## Legal Notice

All company records, customer identities, and contact details are synthetic. This repository is a software engineering demonstration and does not constitute legal advice.

## License

MIT — see [LICENSE](LICENSE).
