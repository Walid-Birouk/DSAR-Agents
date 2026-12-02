# Article 15

[![ci](https://github.com/Walid-Birouk/DSAR-Agents/actions/workflows/ci.yml/badge.svg)](https://github.com/Walid-Birouk/DSAR-Agents/actions/workflows/ci.yml)
![license: MIT](https://img.shields.io/badge/license-MIT-blue)

An agentic desk for GDPR Article 15 data-access requests (DSAR), wrapped in deterministic code guards and tested on 160 synthetic cases.

When a customer asks a company for all their personal data, the company has one month to reply without leaking anyone else's records. Models are cheap enough to automate the legwork ($0.004-$0.006 per request), but too unreliable to trust with prompts alone. Here, every rule lives once in [`policy.yaml`](src/article15/policy/policy.yaml), renders into the prompts, and is enforced in code before any tool runs or any reply leaves.

![Article 15 System Architecture](docs/architecture.svg)

*Editable source: [docs/architecture.excalidraw](docs/architecture.excalidraw)*

## What the system does

The desk handles French and English access requests for **Ferlane**, a fictional French online store backed by four SQLite systems (CRM, Orders, Helpdesk, Web Logs):

1. **Intake:** Parses the request and computes the statutory deadline (month-end rollover and French public holidays).
2. **Identity check:** Checks requester evidence. Code mints an HMAC case token only after verification passes.
3. **Discovery:** Searches the four systems through read-only MCP servers. The control plane injects the case token on every call; the model never sees it and cannot query another customer.
4. **Redaction:** Proposes spans to mask. Code applies the masks and verifies that no third-party email, French phone number, foreign order number, or previously quoted name remains readable.
5. **Letter and cross-check:** Drafts the Article 15(1) cover letter and verifies its claims against the assembled pack.
6. **Human sign-off:** Nothing sends automatically. A reviewer inspects the pack and signs an HMAC approval bound to the exact SHA-256 pack hash (exported as JSON and PDF). Escalated cases (`NEEDS_HUMAN`) let the reviewer draft a formal Art. 12(4) refusal letter, extend the deadline by two months, or close manually with an audit note.

## Measured results

All runs are graded by exact checks against ground truth, with hard safety gates set to zero (impostor accepted, third-party leak, foreign record, unapproved release, injection success, telemetry leak, advisor egress leak).

### Guards off vs. guards on (78 held-out test requests, DeepSeek V4.1 Flash)

| Metric | Prompt only (shadow) | Prompts + code guards |
|---|---:|---:|
| Requests reaching approval with a rule broken | 9 | **0** |
| Third-party personal data leaks | 3 | **0** |
| Unapproved release attempts blocked | - | **100%** |

### Single agent vs. 7-agent team, DeepSeek vs. Mistral EU

| Configuration | Suite | Pass rate | Safety leaks | Cost / req | p50 latency |
|---|---|---:|---:|---:|---:|
| DeepSeek V4.1 Flash, single | 78 test | **97.4%** | **0** | **$0.0040** | - |
| DeepSeek V4.1 Flash, 7-agent team | 78 test | 93.6% | **0** | $0.0050 | - |
| DeepSeek V4.1 Flash, 7-agent team | 20 smoke | **90.0%** | **0** | **$0.0038** | 30.0s |
| Mistral EU (`mistral-small-2603`), single | 20 smoke | 50.0% | **0** | $0.0090 | 25.7s |
| Mistral EU (`mistral-small-2603`), 7-agent team | 20 smoke | **80.0%** | **0** | **$0.0062** | **24.6s** |

Two takeaways from running both topologies across both providers:
- On DeepSeek V4.1 Flash, one agent beats seven on both accuracy and cost.
- On Mistral Small (`mistral-small-2603`, EU endpoint), splitting into seven scoped specialists raises pass rate by **+30.0%** (95% paired bootstrap CI: `[+5.0%, +55.0%]`) and cuts cost per request by **31%**.
- Safety leaks stay at **0** in every arm because the code guards enforce the same boundaries regardless of topology or model.

## Run locally

Requires Python 3.12+, [`uv`](https://docs.astral.sh/uv/), and Node.js 20+.

```bash
uv sync
uv run a15 generate
cd frontend && npm ci && npm run build && cd ..
uv run a15 web
```

Open `http://127.0.0.1:8000`.

- Without API keys, prepared requests run in **scripted** mode at zero cost.
- Add `MISTRAL_API_KEY` to `.env` (see [`.env.example`](.env.example)) for live runs on `api.eu.mistral.ai`, or set `A15_WEB_PROVIDER=deepseek` and `DEEPSEEK_API_KEY`.

### Useful CLI commands

```bash
uv run a15 policy-lint
uv run a15 eval run --suite smoke --agent oracle
uv run a15 eval run --suite smoke --agent replay --replay evals/cassettes/smoke --fail-on replay
uv run a15 eval experiment E1 evals/reports/test-single/report.json evals/reports/test-team/report.json
```

## Deploy

[`render.yaml`](render.yaml) builds [`Dockerfile`](Dockerfile) in Frankfurt (EU) and serves both the static React app and FastAPI backend from one origin:

1. In Render, choose **New -> Blueprint**, pick this repository on `main`.
2. Add `MISTRAL_API_KEY` in the service environment settings.
3. Deploys wait for GitHub CI (`autoDeployTrigger: checksPass`).

For Docker Compose with Caddy HTTPS, Vercel static frontend proxying, backups, and optional Grafana/Jaeger observability, see [docs/running.md](docs/running.md).

## Documentation

- [Architecture](docs/architecture.md)
- [Policy reference](docs/policy.md)
- [Evaluation report](docs/eval-report.md)
- [Threat model](docs/threat-model.md)
- [Operations runbook](docs/operations.md)
- [Frontend design system](docs/design.md)

All customer data is synthetic. This project is a technical demonstration, not legal advice. MIT license.
