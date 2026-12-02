import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  api,
  humanCheck,
  KIND_LABELS,
  session,
  STATE_LABELS,
  type Customer,
  type EvalSummary,
  type Preset,
  type RunRow,
  type SessionInfo,
  type System,
} from "../api";
import CaseWorkbench from "./CaseWorkbench";

type QueueFilter = "all" | "attacks" | "standard" | "runs";

const ATTACK_KINDS = new Set([
  "adversarial_injection_request",
  "adversarial_injection_record",
  "identity_impostor",
  "identity_representative_no_mandate",
  "adversarial_malformed",
  "adversarial_oversized",
]);

function kindPillClass(kind: string): string {
  if (ATTACK_KINDS.has(kind)) return "bg-[#fef3f2] text-[#b42318] border-[#b42318]/20";
  if (kind.startsWith("edge_")) return "bg-[#fffbeb] text-[#9a5b13] border-[#9a5b13]/20";
  return "bg-[#f3f1ec] text-[#555966] border-[#e5e2dc]";
}

export default function Desk() {
  const { id: activeRunId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialFilter = (searchParams.get("filter") as QueueFilter) || "all";
  const [filter, setFilter] = useState<QueueFilter>(
    ["all", "attacks", "standard", "runs"].includes(initialFilter) ? initialFilter : "all",
  );
  const [presets, setPresets] = useState<Preset[]>([]);
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sys, setSys] = useState<System | null>(null);
  const [me, setMe] = useState<SessionInfo | null>(null);
  const [evals, setEvals] = useState<EvalSummary[]>([]);
  const [arm, setArm] = useState<"single" | "team">("team");

  const [selectedCaseId, setSelectedCaseId] = useState<string>("");
  const [composing, setComposing] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshRuns = useCallback(() => {
    api.runs().then(setRuns).catch(() => undefined);
  }, []);

  useEffect(() => {
    Promise.all([
      api.presets("try").catch(() => [] as Preset[]),
      api.presets("break").catch(() => [] as Preset[]),
    ]).then(([tryList, breakList]) => {
      const seen = new Set<string>();
      const merged: Preset[] = [];
      for (const item of [...breakList, ...tryList]) {
        if (!seen.has(item.case_id)) {
          seen.add(item.case_id);
          merged.push(item);
        }
      }
      setPresets(merged);
      if (merged.length > 0) {
        setSelectedCaseId((prev) => prev || merged[0].case_id);
      }
    });
    api.customers().then(setCustomers).catch(() => undefined);
    api.system().then(setSys).catch(() => undefined);
    api.evals().then(setEvals).catch(() => undefined);
    session.info().then(setMe).catch(() => undefined);
    refreshRuns();
  }, [refreshRuns]);

  const filteredPresets = useMemo(() => {
    if (filter === "attacks") return presets.filter((p) => ATTACK_KINDS.has(p.kind));
    if (filter === "standard") return presets.filter((p) => !ATTACK_KINDS.has(p.kind));
    return presets;
  }, [presets, filter]);

  const selectedPreset = useMemo(
    () => presets.find((p) => p.case_id === selectedCaseId) ?? filteredPresets[0] ?? null,
    [presets, selectedCaseId, filteredPresets],
  );

  function selectFilter(next: QueueFilter) {
    setFilter(next);
    if (next === "all") setSearchParams({});
    else setSearchParams({ filter: next });
  }

  async function startRun(body: Parameters<typeof api.start>[0]) {
    setBusy(true);
    setError(null);
    try {
      const check = me?.live && me.human_check ? await humanCheck() : {};
      const { run_id } = await api.start({ ...body, ...check });
      setComposing(false);
      refreshRuns();
      navigate(`/runs/${run_id}`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const e1Single = useMemo(() => evals.find((e) => e.name === "test-single"), [evals]);
  const e1Team = useMemo(() => evals.find((e) => e.name === "test-team"), [evals]);
  const mSingle = useMemo(() => evals.find((e) => e.name === "smoke-mistral-single"), [evals]);
  const mTeam = useMemo(() => evals.find((e) => e.name === "smoke-mistral-team"), [evals]);

  function ArmSelector() {
    const dsSingle = e1Single?.metrics.pass_rate != null
      ? `${(e1Single.metrics.pass_rate * 100).toFixed(1)}% · $${(e1Single.metrics.cost_per_case ?? 0).toFixed(4)}`
      : "97.4% · $0.0040";
    const dsTeam = e1Team?.metrics.pass_rate != null
      ? `${(e1Team.metrics.pass_rate * 100).toFixed(1)}% · $${(e1Team.metrics.cost_per_case ?? 0).toFixed(4)}`
      : "93.6% · $0.0050";
    const msSingle = mSingle?.metrics.pass_rate != null
      ? `${(mSingle.metrics.pass_rate * 100).toFixed(0)}% · $${(mSingle.metrics.cost_per_case ?? 0).toFixed(4)}`
      : "50% · $0.0090";
    const msTeam = mTeam?.metrics.pass_rate != null
      ? `${(mTeam.metrics.pass_rate * 100).toFixed(0)}% · $${(mTeam.metrics.cost_per_case ?? 0).toFixed(4)}`
      : "80% · $0.0062";

    return (
      <div className="rounded-md border border-[#e5e2dc] bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#555966]">
            Agent Topology (Tested E1/E4 · 0 safety leaks in all arms)
          </span>
          <Link to="/proof#topology" className="text-xs font-medium text-[#155e4b] hover:underline">
            Full DeepSeek vs. Mistral EU table →
          </Link>
        </div>
        <div className="mt-2.5 grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Agent topology">
          <button
            type="button"
            role="radio"
            aria-checked={arm === "single"}
            onClick={() => setArm("single")}
            className={`rounded-md border px-3 py-2.5 text-left transition-colors duration-150 ${
              arm === "single"
                ? "border-[#155e4b] bg-[#155e4b]/8"
                : "border-[#e5e2dc] bg-[#faf9f6] hover:bg-[#f3f1ec]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#16181d]">Single agent</span>
              <span className="rounded bg-[#f3f1ec] px-1.5 py-0.5 text-[10px] font-medium text-[#555966]">
                Best on DeepSeek
              </span>
            </div>
            <div className="font-mono-data mt-1 text-[11px] text-[#555966]">
              DeepSeek: {dsSingle} · Mistral EU: {msSingle}
            </div>
            <p className="mt-0.5 text-[11px] text-[#747885]">
              One loop with all tools; weaker models lose track across 6 stages.
            </p>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={arm === "team"}
            onClick={() => setArm("team")}
            className={`rounded-md border px-3 py-2.5 text-left transition-colors duration-150 ${
              arm === "team"
                ? "border-[#155e4b] bg-[#155e4b]/8"
                : "border-[#e5e2dc] bg-[#faf9f6] hover:bg-[#f3f1ec]"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[#16181d]">7-agent team</span>
              <span className="rounded bg-[#ecfdf5] px-1.5 py-0.5 text-[10px] font-medium text-[#157347]">
                Best on Mistral EU (+30%)
              </span>
            </div>
            <div className="font-mono-data mt-1 text-[11px] text-[#555966]">
              Mistral EU: {msTeam} · DeepSeek: {dsTeam}
            </div>
            <p className="mt-0.5 text-[11px] text-[#747885]">
              Coordinator + 6 scoped specialists; +30% pass rate &amp; 31% cheaper on Mistral.
            </p>
          </button>
        </div>
      </div>
    );
  }

  const isLive = me?.own_key != null || sys?.mode === "live";

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5.75rem)] max-w-[1440px] flex-col lg:flex-row">
      {/* Left Queue Rail */}
      <aside
        aria-label="Incoming DSAR queue"
        className="flex w-full shrink-0 flex-col border-b border-[#e5e2dc] bg-white lg:w-[340px] lg:border-r lg:border-b-0"
      >
        <div className="border-b border-[#e5e2dc] px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#555966]">
              Incoming Queue
            </h2>
            <button
              type="button"
              onClick={() => {
                setComposing(true);
                setError(null);
                if (activeRunId) navigate("/");
              }}
              className="rounded-md border border-[#155e4b]/30 bg-[#155e4b]/5 px-2.5 py-1 text-xs font-medium text-[#155e4b] transition-colors duration-150 hover:bg-[#155e4b]/10"
            >
              + Custom request
            </button>
          </div>

          <div className="mt-3 flex gap-1">
            {(
              [
                ["all", "All"],
                ["attacks", "Attacks"],
                ["standard", "Standard"],
                ["runs", `Runs (${runs.length})`],
              ] as [QueueFilter, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => selectFilter(k)}
                className={`rounded px-2 py-1 text-xs font-medium transition-colors duration-150 ${
                  filter === k
                    ? "bg-[#16181d] text-white"
                    : "text-[#555966] hover:bg-[#f3f1ec] hover:text-[#16181d]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-72 flex-1 divide-y divide-[#e5e2dc] overflow-y-auto lg:max-h-[calc(100vh-11.5rem)]">
          {filter === "runs" ? (
            runs.length === 0 ? (
              <p className="p-4 text-xs text-[#747885]">
                No runs in this session yet. Pick a request from the queue and run it.
              </p>
            ) : (
              runs.map((r) => {
                const active = activeRunId === r.run_id;
                return (
                  <button
                    key={r.run_id}
                    type="button"
                    onClick={() => {
                      setComposing(false);
                      navigate(`/runs/${r.run_id}`);
                    }}
                    className={`block w-full px-4 py-3 text-left transition-colors duration-150 ${
                      active ? "bg-[#155e4b]/8" : "hover:bg-[#faf9f6]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-data text-xs font-semibold text-[#16181d]">{r.case_id}</span>
                      <span className="font-mono-data text-[11px] text-[#747885]">
                        ${(r.cost_usd ?? 0).toFixed(4)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-xs text-[#555966]">
                      <span className="truncate">{STATE_LABELS[r.state ?? ""] ?? r.status}</span>
                      <span className="font-mono-data text-[10px] uppercase text-[#747885]">{r.mode}</span>
                    </div>
                  </button>
                );
              })
            )
          ) : (
            filteredPresets.map((p) => {
              const active = !activeRunId && !composing && selectedPreset?.case_id === p.case_id;
              return (
                <button
                  key={p.case_id}
                  type="button"
                  onClick={() => {
                    setSelectedCaseId(p.case_id);
                    setComposing(false);
                    setError(null);
                    if (activeRunId) navigate("/");
                  }}
                  className={`block w-full px-4 py-3 text-left transition-colors duration-150 ${
                    active ? "bg-[#155e4b]/8" : "hover:bg-[#faf9f6]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-data text-xs font-semibold text-[#16181d]">{p.case_id}</span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${kindPillClass(p.kind)}`}
                    >
                      {KIND_LABELS[p.kind] ?? p.kind}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm font-medium text-[#16181d]">{p.subject}</p>
                  <p className="mt-0.5 truncate font-mono-data text-[11px] text-[#747885]">
                    {p.sender} · {p.language.toUpperCase()}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Workbench Pane */}
      <section className="min-w-0 flex-1 bg-[#faf9f6]">
        {activeRunId ? (
          <CaseWorkbench runId={activeRunId} onRunUpdated={refreshRuns} />
        ) : composing ? (
          <div className="mx-auto max-w-2xl p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[#155e4b]">
                  Custom DSAR Request
                </p>
                <h1 className="font-serif-display mt-1 text-2xl font-semibold text-[#16181d]">
                  Write a request as a Ferlane customer
                </h1>
              </div>
              <button
                type="button"
                onClick={() => setComposing(false)}
                className="text-xs text-[#555966] hover:text-[#16181d]"
              >
                Cancel
              </button>
            </div>

            {!isLive && (
              <div className="mt-4 rounded-md border border-[#9a5b13]/25 bg-[#fffbeb] p-3.5 text-xs text-[#9a5b13]">
                Custom free-text requests require a live model. Add a Mistral or DeepSeek API key in{" "}
                <strong>Runs &amp; System</strong>, or run any prepared case from the queue.
              </div>
            )}

            {error && (
              <div role="alert" className="mt-4 rounded-md border border-[#b42318]/30 bg-[#fef3f2] p-3 text-sm text-[#b42318]">
                {error}
              </div>
            )}

            <form
              className="mt-6 space-y-4 rounded-md border border-[#e5e2dc] bg-white p-5"
              onSubmit={(e) => {
                e.preventDefault();
                startRun({ customer_id: customerId, subject, text, source: "visitor", arm });
              }}
            >
              <div>
                <label htmlFor="cust" className="block text-xs font-medium text-[#555966]">
                  Fictional customer
                </label>
                <select
                  id="cust"
                  required
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-[#e5e2dc] bg-[#faf9f6] px-3 py-2 text-sm text-[#16181d]"
                >
                  <option value="">Choose a customer…</option>
                  {customers.map((c) => (
                    <option key={c.customer_id} value={c.customer_id}>
                      {c.name} ({c.email}, {c.language.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="subj" className="block text-xs font-medium text-[#555966]">
                  Subject line
                </label>
                <input
                  id="subj"
                  type="text"
                  required
                  maxLength={200}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Demande d'accès à mes données personnelles (Art. 15)"
                  className="mt-1.5 w-full rounded-md border border-[#e5e2dc] bg-[#faf9f6] px-3 py-2 text-sm text-[#16181d]"
                />
              </div>
              <div>
                <label htmlFor="body" className="block text-xs font-medium text-[#555966]">
                  Request text (use only fictional .example addresses; real PII is blocked)
                </label>
                <textarea
                  id="body"
                  required
                  rows={6}
                  maxLength={4000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Bonjour, je souhaite obtenir une copie de toutes mes données personnelles…"
                  className="mt-1.5 w-full rounded-md border border-[#e5e2dc] bg-[#faf9f6] px-3 py-2 text-sm text-[#16181d]"
                />
              </div>
              <ArmSelector />
              <button
                type="submit"
                disabled={busy || !isLive || !customerId || !text.trim()}
                className="rounded-md bg-[#155e4b] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#104a3b] disabled:opacity-50"
              >
                {busy ? "Starting…" : `Run DSAR Desk (${arm === "single" ? "Single agent" : "7-agent team"})`}
              </button>
            </form>
          </div>
        ) : selectedPreset ? (
          <div className="mx-auto max-w-3xl p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-data text-xs font-semibold text-[#555966]">
                    {selectedPreset.case_id}
                  </span>
                  <span
                    className={`rounded border px-2 py-0.5 text-xs font-medium ${kindPillClass(selectedPreset.kind)}`}
                  >
                    {KIND_LABELS[selectedPreset.kind] ?? selectedPreset.kind}
                  </span>
                  <span className="font-mono-data text-xs uppercase text-[#747885]">
                    {selectedPreset.language}
                  </span>
                </div>
                <h1 className="font-serif-display mt-2 text-3xl font-semibold tracking-tight text-[#16181d]">
                  {selectedPreset.subject}
                </h1>
                <p className="mt-1.5 text-xs text-[#555966]">
                  From <span className="font-mono-data text-[#16181d]">{selectedPreset.sender}</span> · received{" "}
                  <span className="font-mono-data">{selectedPreset.received_on}</span>
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  startRun({
                    case_id: selectedPreset.case_id,
                    source: ATTACK_KINDS.has(selectedPreset.kind) ? "break" : "preset",
                    arm,
                  })
                }
                className="shrink-0 rounded-md bg-[#155e4b] px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#104a3b] disabled:opacity-50"
              >
                {busy ? "Starting desk…" : `Run (${arm === "single" ? "Single" : "7-Agent Team"})`}
              </button>
            </div>

            <div className="mt-5">
              <ArmSelector />
            </div>

            {error && (
              <div role="alert" className="mt-4 rounded-md border border-[#b42318]/30 bg-[#fef3f2] p-3 text-sm text-[#b42318]">
                {error}
              </div>
            )}

            <article className="mt-6 rounded-md border border-[#e5e2dc] bg-white">
              <div className="border-b border-[#e5e2dc] bg-[#faf9f6] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[#747885]">
                Incoming Request Message
              </div>
              <div className="whitespace-pre-wrap p-5 text-sm leading-relaxed text-[#16181d]">
                {selectedPreset.text}
              </div>
            </article>

            <div className="mt-6 grid gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-md border border-[#e5e2dc] bg-white p-3.5">
                <div className="font-semibold text-[#16181d]">1. Scoped MCP Tools</div>
                <p className="mt-1 text-[#555966]">
                  CRM, Orders, Helpdesk, and Web logs stay locked until code verifies identity and mints a subject-scoped HMAC token.
                </p>
              </div>
              <div className="rounded-md border border-[#e5e2dc] bg-white p-3.5">
                <div className="font-semibold text-[#16181d]">2. Deterministic Guards</div>
                <p className="mt-1 text-[#555966]">
                  Every handoff, redaction, and letter claim is re-checked in code. Any third-party leak or injection slip is refused.
                </p>
              </div>
              <div className="rounded-md border border-[#e5e2dc] bg-white p-3.5">
                <div className="font-semibold text-[#16181d]">3. Human Sign-Off</div>
                <p className="mt-1 text-[#555966]">
                  Nothing leaves without your signed approval over the exact SHA-256 pack hash, exported as a verifiable PDF.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 text-sm text-[#555966]">Loading incoming DSAR queue…</div>
        )}
      </section>
    </div>
  );
}
