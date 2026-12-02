# Architecture

System overview and mapping from components to source modules.

```text
 browser ── HTTPS (Caddy) ──> web app: FastAPI (src/article15/web) + React (frontend/)
                                 | sandboxes per session, job queue, SSE, reviewer, audit log
                                 v
 desk runner (desk/runner.py) ── one case: state machine, scope authority, notifier, checkpoints
   | arm "single": one agent with every tool          | arm "team": coordinator + 6 specialists (desk/team.py)
   v                                                  v
 agent core (core/): bounded loop, tools, caps, record/replay, providers with retries, breakers, fallback
   | MCP (in-process, real protocol)                  | A2A (in-process or a15 advisor serve)
   v                                                  v
 CRM, orders, helpdesk, web logs, notifier            DPO advisor (advisor/): minimised summary, egress filter
 (mcp_servers/, subject-scoped by case tokens)

 every event ──> events.jsonl + OpenTelemetry spans (telemetry/) ──> spans.jsonl, OTLP collector, Jaeger, Grafana
 every run ──> case.json, pack.json, tool_log.jsonl, transcript.json ──> graders (evals/) ──> report.json/md
```

| Component | Code |
|---|---|
| Agents | `desk/team.py`, `desk/roles/*.md`; single-agent baseline `desk/single_role.md` |
| Case lifecycle | `case/machine.py` (transitions and guards), `case/models.py` |
| MCP and A2A | `mcp_servers/`, `core/mcp_tools.py`, `scope/`; `advisor/` |
| Context design | stage tools and typed handoffs (`desk/case_tools.py`, `schemas.py`); code-built slices (`desk/team.py`) |
| Human approval | `desk/release.py`, `case/approvals.py`; reviewer panel in the web app; Art. 12(4) refusal letter (`desk/refusal.py`), sent by a person |
| Triage by code | right after identity: earlier requests and history size send a case to a person, with the advisor's view (`desk/case_tools.py` `triage`) |
| Policy as code | `policy/policy.yaml` (v1) and `policy/policy-v2.yaml` (E3: staff names too), `policy/render.py`, `policy/lint.py`; guards in `case/machine.py`, `scope/`, `advisor/egress.py`; R-OTHERS's `redact` list drives the redaction verifier, the pack and the graders |
| Safety | scoped tools, claims cross-check (`desk/claims.py`), redaction verifier (`desk/redaction.py`: what the model hid, other customers' order numbers, emails, phones; staff names under v2), caps |
| Data copy | `pack.json` and a PDF rendered from it with no library (`desk/pdf.py`; each page carries the pack hash) |
| Evaluation | `evals/` (suites, graders, metrics, judge, runner, reports, broken versions, experiments, golden 20); recordings kept in step with the code by `--rebaseline` and `--continue-from` (`core/replay.py`); committed reports in `evals/reports/` |
| Observability | `telemetry/otel.py`, `core/events.py`; `deploy/observability/` |
| Resilience | `core/resilience.py`, `core/live.py`, `desk/checkpoints.py`, operation IDs in `notifier/store.py` |
| Web app | `web/` (service, guards, store, app), `frontend/`, `deploy/`, `render.yaml` |
