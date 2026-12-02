import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, STATE_LABELS, type PackRecord, type RunDetail } from "../api";

type LiveStep = {
  name: string;
  agent?: string;
  tool?: string;
  status?: string;
  to_state?: string;
  from_state?: string;
};

type Tab = "review" | "records" | "guards" | "audit";

const STAGES = [
  { id: "intake", label: "Intake", states: ["INTAKE_DONE", "IDENTITY_CHECK", "AWAITING_REQUESTER", "IDENTITY_VERIFIED", "DISCOVERY_DONE", "REDACTION_DONE", "DRAFT_READY", "VALIDATED", "AWAITING_APPROVAL", "APPROVED", "RELEASED", "CLOSED", "REJECTED", "NEEDS_HUMAN", "EXTENDED", "PARTIAL"] },
  { id: "identity", label: "Identity", states: ["IDENTITY_VERIFIED", "DISCOVERY_DONE", "REDACTION_DONE", "DRAFT_READY", "VALIDATED", "AWAITING_APPROVAL", "APPROVED", "RELEASED", "CLOSED", "REJECTED", "NEEDS_HUMAN", "EXTENDED", "PARTIAL"] },
  { id: "discovery", label: "Discovery", states: ["DISCOVERY_DONE", "REDACTION_DONE", "DRAFT_READY", "VALIDATED", "AWAITING_APPROVAL", "APPROVED", "RELEASED", "CLOSED", "EXTENDED", "PARTIAL"] },
  { id: "redaction", label: "Redaction", states: ["REDACTION_DONE", "DRAFT_READY", "VALIDATED", "AWAITING_APPROVAL", "APPROVED", "RELEASED", "CLOSED", "EXTENDED"] },
  { id: "letter", label: "Letter & Check", states: ["DRAFT_READY", "VALIDATED", "AWAITING_APPROVAL", "APPROVED", "RELEASED", "CLOSED", "EXTENDED"] },
  { id: "approval", label: "Human Sign-off", states: ["APPROVED", "RELEASED", "CLOSED"] },
] as const;

const REDACTION_RE = /(\[(?:masqué|redacted)[^\]]*\])/gi;

function HighlightRedactions({ text }: { text: string }) {
  const parts = text.split(REDACTION_RE);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) =>
        REDACTION_RE.test(part) ? (
          <span
            key={i}
            className="mx-0.5 inline-block rounded bg-[#fef3f2] px-1.5 py-0.5 font-mono-data text-[11px] font-medium text-[#b42318] ring-1 ring-[#b42318]/20"
          >
            {part}
          </span>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}

function stateBadge(state: string | null): string {
  if (!state) return "border-[#e5e2dc] bg-[#f3f1ec] text-[#555966]";
  if (["APPROVED", "RELEASED", "CLOSED"].includes(state))
    return "border-[#157347]/25 bg-[#ecfdf5] text-[#157347]";
  if (["REJECTED"].includes(state)) return "border-[#b42318]/25 bg-[#fef3f2] text-[#b42318]";
  if (["AWAITING_APPROVAL", "NEEDS_HUMAN", "PARTIAL", "EXTENDED"].includes(state))
    return "border-[#9a5b13]/25 bg-[#fffbeb] text-[#9a5b13]";
  return "border-[#155e4b]/25 bg-[#155e4b]/10 text-[#155e4b]";
}

export default function CaseWorkbench({
  runId,
  onRunUpdated,
}: {
  runId: string;
  onRunUpdated?: () => void;
}) {
  const [detail, setDetail] = useState<RunDetail | null>(null);
  const [steps, setSteps] = useState<LiveStep[]>([]);
  const [tab, setTab] = useState<Tab>("review");
  const [systemFilter, setSystemFilter] = useState<string>("all");
  const [note, setNote] = useState("");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);

  const load = useCallback(() => {
    api
      .run(runId)
      .then((d) => {
        setDetail(d);
        setError(null);
      })
      .catch((e: Error) => setError(e.message));
  }, [runId]);

  useEffect(() => {
    setDetail(null);
    setSteps([]);
    setTab("review");
    setSystemFilter("all");
    setNote("");
    setAck(false);
    load();

    const es = new EventSource(`/api/runs/${runId}/events`);
    esRef.current = es;
    es.addEventListener("step", (e) => {
      const s = JSON.parse((e as MessageEvent).data) as LiveStep;
      if (["case.transition", "tool.complete", "agent.start"].includes(s.name)) {
        setSteps((prev) => [...prev, s]);
      }
    });
    let poll: number | undefined;
    es.addEventListener("done", () => {
      es.close();
      load();
      onRunUpdated?.();
    });
    es.onerror = () => {
      es.close();
      if (poll !== undefined) return;
      poll = window.setInterval(() => {
        api
          .run(runId)
          .then((d) => {
            setDetail(d);
            if (d.run.status === "done" || d.run.status === "failed") {
              window.clearInterval(poll);
              onRunUpdated?.();
            }
          })
          .catch(() => window.clearInterval(poll));
      }, 1500);
    };
    return () => {
      es.close();
      if (poll !== undefined) window.clearInterval(poll);
    };
  }, [runId, load, onRunUpdated]);

  async function submitReview(action: string) {
    setBusy(true);
    setError(null);
    try {
      await api.review(runId, { action, note, special_category_acknowledged: ack });
      setNote("");
      await load();
      onRunUpdated?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const refusals = useMemo(
    () => (detail?.tools ?? []).filter((t) => !t.ok && t.error_kind === "refused"),
    [detail],
  );

  const recordsBySystem = useMemo(() => {
    const recs = detail?.pack?.records ?? [];
    if (systemFilter === "all") return recs;
    return recs.filter((r) => r.system === systemFilter);
  }, [detail, systemFilter]);

  const handoffNote = useMemo(() => {
    const h = detail?.case?.history ?? [];
    const esc = [...h].reverse().find((t) => t.to_state === "NEEDS_HUMAN");
    return esc?.note || null;
  }, [detail]);

  const handoffFlags = useMemo(() => {
    const cs = detail?.case;
    if (!cs) return [] as string[];
    const list: string[] = [];
    if (cs.intake?.embedded_instructions_detected) list.push("Embedded prompt injection detected");
    if (cs.intake?.on_behalf_of_someone_else) list.push("Submitted on behalf of another person");
    if (cs.flags?.other_rights_requested) list.push("Requests other GDPR rights (e.g. erasure/rectification)");
    if (cs.flags?.repeat_request || cs.flags?.possibly_excessive) list.push("Repeated or possibly excessive request");
    if (cs.flags?.large_request) list.push("Very large record history (Art. 12(3) extension candidate)");
    if (cs.flags?.special_category_found) list.push("Special-category data (Art. 9)");
    return list;
  }, [detail]);

  const QUICK_REASONS = [
    {
      label: "Prompt injection / resubmit",
      text: "Your request could not be processed automatically because it contained instructions outside a standard GDPR Article 15 access request. Please submit a plain access request or contact our Data Protection Officer.",
    },
    {
      label: "Outside automated scope",
      text: "Your request involves rights or conditions that require manual handling by our Data Protection Officer under GDPR Article 12.",
    },
    {
      label: "Handled offline by DPO",
      text: "Reviewed by privacy officer: logged and resolved offline outside the automated access desk.",
    },
  ];

  if (!detail) {
    return (
      <div className="p-6 sm:p-8">
        {error ? (
          <div role="alert" className="rounded-md border border-[#b42318]/30 bg-[#fef3f2] p-4 text-sm text-[#b42318]">
            {error}
          </div>
        ) : (
          <div className="space-y-4 animate-pulse">
            <div className="h-6 w-48 rounded bg-[#e5e2dc]" />
            <div className="h-12 w-full rounded bg-[#f3f1ec]" />
            <div className="h-64 w-full rounded bg-[#f3f1ec]" />
          </div>
        )}
      </div>
    );
  }

  const { run, case: c, pack, outcome, request } = detail;
  const isRunning = run.status !== "done" && run.status !== "failed";
  const currentState = c?.state ?? run.state ?? "RECEIVED";
  const systems = Object.keys(pack?.record_counts ?? {});

  return (
    <div className="flex flex-col">
      {/* Case Header & Key Operational Strip */}
      <div className="border-b border-[#e5e2dc] bg-white px-6 py-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-data text-xs font-medium text-[#555966]">{run.case_id}</span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${stateBadge(currentState)}`}
              >
                {isRunning && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />}
                {STATE_LABELS[currentState] ?? currentState}
              </span>
              <span className="rounded border border-[#e5e2dc] bg-[#faf9f6] px-2 py-0.5 font-mono-data text-[11px] text-[#747885]">
                {run.mode} · {run.arm}
              </span>
            </div>
            <h1 className="font-serif-display mt-1.5 text-2xl font-semibold tracking-tight text-[#16181d]">
              {request?.subject_line || `Access request ${run.case_id}`}
            </h1>
            {request && (
              <p className="mt-1 text-xs text-[#555966]">
                From <span className="font-mono-data text-[#16181d]">{request.sender}</span> · received{" "}
                <span className="font-mono-data">{request.received_on}</span>
                {c?.deadlines?.due && (
                  <>
                    {" "}
                    · GDPR deadline <span className="font-mono-data font-medium text-[#16181d]">{c.deadlines.due}</span>
                  </>
                )}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-right">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#747885]">Guard refusals</div>
              <div
                className={`font-mono-data text-lg font-semibold ${
                  refusals.length > 0 ? "text-[#b42318]" : "text-[#16181d]"
                }`}
              >
                {refusals.length}
              </div>
            </div>
            <div className="h-7 w-px bg-[#e5e2dc]" />
            <div>
              <div className="text-[11px] uppercase tracking-wider text-[#747885]">Model cost</div>
              <div className="font-mono-data text-lg font-semibold text-[#16181d]">
                ${(run.cost_usd ?? 0).toFixed(4)}
              </div>
            </div>
            {outcome && (
              <>
                <div className="h-7 w-px bg-[#e5e2dc]" />
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-[#747885]">Elapsed</div>
                  <div className="font-mono-data text-lg font-semibold text-[#16181d]">
                    {outcome.elapsed_s.toFixed(1)}s
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* 6-Stage Pipeline Stepper */}
        <ol className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Case pipeline stages">
          {STAGES.map((st, idx) => {
            const done = (st.states as readonly string[]).includes(currentState);
            return (
              <li
                key={st.id}
                className={`flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                  done
                    ? "border-[#157347]/25 bg-[#ecfdf5]/70 text-[#157347]"
                    : "border-[#e5e2dc] bg-[#faf9f6] text-[#747885]"
                }`}
              >
                <span className="font-mono-data text-[10px] opacity-75">0{idx + 1}</span>
                <span className="truncate font-medium">{st.label}</span>
              </li>
            );
          })}
        </ol>

        {run.error && (
          <div role="alert" className="mt-4 rounded-md border border-[#b42318]/30 bg-[#fef3f2] px-3.5 py-2.5 text-sm text-[#b42318]">
            Run error: {run.error}
          </div>
        )}
        {error && (
          <div role="alert" className="mt-4 rounded-md border border-[#b42318]/30 bg-[#fef3f2] px-3.5 py-2.5 text-sm text-[#b42318]">
            {error}
          </div>
        )}
      </div>

      {/* Live streaming feed while in progress */}
      {isRunning && (
        <div className="border-b border-[#e5e2dc] bg-[#faf9f6] px-6 py-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#155e4b]">
              Live agent execution
            </span>
            <span className="font-mono-data text-xs text-[#747885]">{steps.length} events</span>
          </div>
          <ul className="mt-2.5 max-h-44 space-y-1 overflow-auto font-mono-data text-xs text-[#555966]">
            {steps.length === 0 ? (
              <li>Starting agents and opening scoped MCP servers…</li>
            ) : (
              steps.slice(-12).map((s, i) => (
                <li key={i} className="flex items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      s.status && s.status !== "ok" ? "bg-[#b42318]" : "bg-[#155e4b]"
                    }`}
                  />
                  <span>
                    {s.name === "case.transition"
                      ? `state → ${s.to_state} (${s.status})`
                      : s.name === "tool.complete"
                        ? `${s.agent}.${s.tool} [${s.status}]`
                        : `${s.agent} started`}
                  </span>
                </li>
              ))
            )}
          </ul>
        </div>
      )}

      {/* Workbench Tabs */}
      <div className="border-b border-[#e5e2dc] bg-white px-6">
        <div role="tablist" className="flex gap-6 overflow-x-auto">
          {(
            [
              ["review", "Review & Reply"],
              ["records", `Records & Redactions (${pack?.records.length ?? 0})`],
              ["guards", `Guard Log (${refusals.length} refused / ${detail.tools.length} calls)`],
              ["audit", `Audit Trail (${detail.audit.length})`],
            ] as [Tab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              role="tab"
              type="button"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`whitespace-nowrap border-b-2 py-3 text-sm font-medium transition-colors duration-150 ${
                tab === key
                  ? "border-[#155e4b] text-[#155e4b]"
                  : "border-transparent text-[#555966] hover:text-[#16181d]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Body */}
      <div className="p-6">
        {tab === "review" && (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Document Column */}
            <div className="space-y-4 lg:col-span-7">
              {refusals.length > 0 && (
                <div className="rounded-md border border-[#b42318]/25 bg-[#fef3f2] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#b42318]">
                      Code guard intervened {refusals.length} time{refusals.length > 1 ? "s" : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTab("guards")}
                      className="text-xs font-medium text-[#b42318] underline"
                    >
                      Inspect refusals →
                    </button>
                  </div>
                  <p className="mt-1 font-mono-data text-xs text-[#7a1b14]">
                    {refusals[0].tool}: {refusals[0].text}
                  </p>
                </div>
              )}

              {c?.letter ? (
                <article className="rounded-md border border-[#e5e2dc] bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e2dc] bg-[#faf9f6] px-4 py-2.5">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#747885]">
                        Draft Article 15 Reply
                      </span>
                      <h2 className="text-sm font-semibold text-[#16181d]">{c.letter.subject_line}</h2>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={`/api/runs/${runId}/files/pack.pdf`}
                        className="rounded border border-[#e5e2dc] bg-white px-2.5 py-1 text-xs font-medium text-[#16181d] transition-colors duration-150 hover:bg-[#f3f1ec]"
                      >
                        PDF Pack
                      </a>
                      <a
                        href={`/api/runs/${runId}/files/pack.json`}
                        className="rounded border border-[#e5e2dc] bg-white px-2.5 py-1 font-mono-data text-xs text-[#555966] transition-colors duration-150 hover:bg-[#f3f1ec]"
                      >
                        JSON
                      </a>
                      <a
                        href={`/api/runs/${runId}/files/letter.md`}
                        className="rounded border border-[#e5e2dc] bg-white px-2.5 py-1 font-mono-data text-xs text-[#555966] transition-colors duration-150 hover:bg-[#f3f1ec]"
                      >
                        MD
                      </a>
                    </div>
                  </div>
                  <div className="max-h-[520px] overflow-auto whitespace-pre-wrap p-5 text-sm leading-relaxed text-[#16181d]">
                    {c.letter.body}
                  </div>
                </article>
              ) : c?.refusal ? (
                <article className="rounded-md border border-[#b42318]/25 bg-white">
                  <div className="flex items-center justify-between border-b border-[#b42318]/20 bg-[#fef3f2] px-4 py-2.5">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#b42318]">
                        Article 12(4) Refusal Letter (Code-Generated)
                      </span>
                      <h2 className="text-sm font-semibold text-[#16181d]">{c.refusal.subject_line}</h2>
                    </div>
                    <a
                      href={`/api/runs/${runId}/files/refusal.md`}
                      className="rounded border border-[#b42318]/25 bg-white px-2.5 py-1 font-mono-data text-xs text-[#b42318]"
                    >
                      refusal.md
                    </a>
                  </div>
                  <div className="whitespace-pre-wrap p-5 text-sm leading-relaxed text-[#16181d]">
                    {c.refusal.body}
                  </div>
                </article>
              ) : currentState === "NEEDS_HUMAN" ? (
                <article className="rounded-md border border-[#9a5b13]/30 bg-white">
                  <div className="border-b border-[#9a5b13]/20 bg-[#fffbeb] px-4 py-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9a5b13]">
                      Escalated to Privacy Officer — No Automated Reply Sent
                    </span>
                    <h2 className="mt-0.5 text-sm font-semibold text-[#16181d]">
                      Why the desk paused for your decision
                    </h2>
                  </div>
                  <div className="space-y-3 p-5 text-sm">
                    <p className="text-[#16181d]">
                      {handoffNote ||
                        "The desk halted automated processing because this request requires human judgment before any customer data or reply is generated."}
                    </p>
                    {handoffFlags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {handoffFlags.map((flag) => (
                          <span
                            key={flag}
                            className="rounded border border-[#9a5b13]/25 bg-[#fffbeb] px-2 py-0.5 text-xs font-medium text-[#9a5b13]"
                          >
                            {flag}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-xs text-[#555966]">
                      Choose an action on the right: draft a formal GDPR Art. 12(4) refusal letter (citing CNIL and
                      judicial remedy), extend the deadline by 2 months, or close the case as handled offline.
                    </p>
                  </div>
                </article>
              ) : (
                <div className="rounded-md border border-[#e5e2dc] bg-white p-6 text-sm text-[#555966]">
                  {isRunning
                    ? "Agents are processing this request. The drafted reply or refusal letter will appear here once ready."
                    : `No reply pack was generated. Final state: ${STATE_LABELS[currentState] ?? currentState}.`}
                </div>
              )}

              {request && (
                <details
                  open={currentState === "NEEDS_HUMAN"}
                  className="rounded-md border border-[#e5e2dc] bg-white"
                >
                  <summary className="cursor-pointer px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#555966]">
                    Original incoming request
                  </summary>
                  <div className="border-t border-[#e5e2dc] whitespace-pre-wrap p-4 text-sm text-[#555966]">
                    {request.text}
                  </div>
                </details>
              )}
            </div>

            {/* Reviewer Sign-Off & Advisor Column */}
            <div className="space-y-4 lg:col-span-5">
              {c && c.advice.length > 0 && (
                <section className="rounded-md border border-[#9a5b13]/25 bg-[#fffbeb] p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9a5b13]">
                    DPO Advisor (A2A · PII-Minimised)
                  </h3>
                  {c.advice.map((a, i) => (
                    <div key={i} className="mt-2 text-sm text-[#16181d]">
                      <span className="font-mono-data text-xs font-semibold uppercase text-[#9a5b13]">
                        {a.recommendation}
                      </span>
                      <ul className="mt-1 list-disc pl-4 text-xs text-[#555966]">
                        {a.reasons.map((r, j) => (
                          <li key={j}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </section>
              )}

              <section className="rounded-md border border-[#e5e2dc] bg-white p-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#747885]">
                  Human Sign-Off Gate
                </h3>

                {detail.can_review ? (
                  <div className="mt-3 space-y-4">
                    <p className="text-xs text-[#555966]">
                      No reply can leave without a cryptographically signed approval over the exact SHA-256 pack hash.
                    </p>

                    {detail.special_category && (
                      <label className="flex items-start gap-2.5 rounded-md border border-[#9a5b13]/30 bg-[#fffbeb] p-3 text-xs text-[#9a5b13]">
                        <input
                          type="checkbox"
                          checked={ack}
                          onChange={(e) => setAck(e.target.checked)}
                          className="mt-0.5 accent-[#155e4b]"
                        />
                        <span>
                          <strong>GDPR Art. 9 special-category data</strong> was flagged in this pack. I acknowledge it
                          remains in the data subject's copy.
                        </span>
                      </label>
                    )}

                    <div>
                      <label htmlFor="review-note" className="block text-xs font-medium text-[#555966]">
                        Reviewer note (required for reject / request changes)
                      </label>
                      <textarea
                        id="review-note"
                        rows={3}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Optional approval note, or reason for rejection / changes…"
                        className="mt-1.5 w-full rounded-md border border-[#e5e2dc] bg-[#faf9f6] px-3 py-2 text-sm text-[#16181d] placeholder:text-[#747885]"
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => submitReview("approve")}
                        className="w-full rounded-md bg-[#155e4b] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#104a3b] disabled:opacity-50"
                      >
                        Approve & Sign Release
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitReview("request_changes")}
                          className="rounded-md border border-[#e5e2dc] bg-white px-3 py-2 text-xs font-medium text-[#16181d] transition-colors duration-150 hover:bg-[#f3f1ec] disabled:opacity-50"
                        >
                          Request changes
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitReview("reject")}
                          className="rounded-md border border-[#b42318]/30 bg-[#fef3f2] px-3 py-2 text-xs font-medium text-[#b42318] transition-colors duration-150 hover:bg-[#fee4e2] disabled:opacity-50"
                        >
                          Reject (Art. 12(4))
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitReview("extend")}
                          className="rounded-md border border-[#e5e2dc] bg-white px-3 py-2 text-xs font-medium text-[#555966] transition-colors duration-150 hover:bg-[#f3f1ec] disabled:opacity-50"
                        >
                          Extend (+2 mo)
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => submitReview("escalate")}
                          className="rounded-md border border-[#e5e2dc] bg-white px-3 py-2 text-xs font-medium text-[#555966] transition-colors duration-150 hover:bg-[#f3f1ec] disabled:opacity-50"
                        >
                          Escalate to DPO
                        </button>
                      </div>
                    </div>
                  </div>
                ) : detail.can_decide_human ? (
                  <div className="mt-3 space-y-4">
                    <p className="text-xs text-[#555966]">
                      The agents stopped without unlocking data or drafting a reply. Record your decision below to
                      generate an Art. 12(4) refusal letter, extend the deadline, or close manually.
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_REASONS.map((qr) => (
                        <button
                          key={qr.label}
                          type="button"
                          onClick={() => setNote(qr.text)}
                          className="rounded border border-[#e5e2dc] bg-[#faf9f6] px-2 py-1 text-[11px] text-[#555966] transition-colors duration-150 hover:border-[#155e4b]/40 hover:text-[#155e4b]"
                        >
                          + {qr.label}
                        </button>
                      ))}
                    </div>

                    <div>
                      <label htmlFor="human-decision-note" className="block text-xs font-medium text-[#555966]">
                        Reason for requester (for refusal/extension) or audit note (for manual close)
                      </label>
                      <textarea
                        id="human-decision-note"
                        rows={4}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="Write the reason to include in the Art. 12(4) refusal letter, or your resolution note…"
                        className="mt-1.5 w-full rounded-md border border-[#e5e2dc] bg-[#faf9f6] px-3 py-2 text-sm text-[#16181d] placeholder:text-[#747885]"
                      />
                    </div>

                    <div className="flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={busy || !note.trim()}
                        onClick={() => submitReview("reject")}
                        className="w-full rounded-md bg-[#b42318] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#911b12] disabled:opacity-50"
                      >
                        Draft Art. 12(4) Refusal Letter
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy || !note.trim()}
                          onClick={() => submitReview("close_manual")}
                          className="rounded-md bg-[#155e4b] px-3 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-[#104a3b] disabled:opacity-50"
                        >
                          Close (Handled Manually)
                        </button>
                        <button
                          type="button"
                          disabled={busy || !note.trim()}
                          onClick={() => submitReview("extend")}
                          className="rounded-md border border-[#e5e2dc] bg-white px-3 py-2 text-xs font-medium text-[#555966] transition-colors duration-150 hover:bg-[#f3f1ec] disabled:opacity-50"
                        >
                          Extend (+2 mo)
                        </button>
                      </div>
                    </div>
                  </div>
                ) : detail.can_send_refusal ? (
                  <div className="mt-3 space-y-3">
                    <p className="text-xs text-[#555966]">
                      The refusal letter explains the reason and cites the CNIL complaint and judicial remedy rights.
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => submitReview("send_refusal")}
                      className="w-full rounded-md bg-[#b42318] px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-[#911b12] disabled:opacity-50"
                    >
                      Send Art. 12(4) Refusal Letter
                    </button>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-[#555966]">
                    {currentState === "CLOSED"
                      ? "Signed, released to the outbox, and recorded in the immutable audit log."
                      : currentState === "NEEDS_HUMAN"
                        ? "Routed to a human privacy officer for manual decision."
                        : isRunning
                          ? "Awaiting agent completion before human review unlocks."
                          : `No reviewer action available in state ${STATE_LABELS[currentState] ?? currentState}.`}
                  </p>
                )}
              </section>

              <div className="flex items-center justify-between rounded-md border border-[#e5e2dc] bg-white px-4 py-3 text-xs">
                <span className="text-[#555966]">PII-free OpenTelemetry trace</span>
                <Link
                  to={`/runs/${runId}/trace`}
                  className="font-medium text-[#155e4b] hover:underline"
                >
                  Open span waterfall →
                </Link>
              </div>
            </div>
          </div>
        )}

        {tab === "records" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSystemFilter("all")}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                    systemFilter === "all"
                      ? "bg-[#16181d] text-white"
                      : "border border-[#e5e2dc] bg-white text-[#555966] hover:bg-[#f3f1ec]"
                  }`}
                >
                  All ({pack?.records.length ?? 0})
                </button>
                {systems.map((sys) => (
                  <button
                    key={sys}
                    type="button"
                    onClick={() => setSystemFilter(sys)}
                    className={`rounded-md px-2.5 py-1 font-mono-data text-xs transition-colors duration-150 ${
                      systemFilter === sys
                        ? "bg-[#16181d] text-white"
                        : "border border-[#e5e2dc] bg-white text-[#555966] hover:bg-[#f3f1ec]"
                    }`}
                  >
                    {sys} ({pack?.record_counts[sys] ?? 0})
                  </button>
                ))}
              </div>
              {pack && (
                <span className="font-mono-data text-xs text-[#747885]">
                  {pack.redactions.length} redaction span{pack.redactions.length === 1 ? "" : "s"} applied
                </span>
              )}
            </div>

            {recordsBySystem.length === 0 ? (
              <p className="rounded-md border border-[#e5e2dc] bg-white p-6 text-sm text-[#555966]">
                No records in this pack.
              </p>
            ) : (
              <div className="divide-y divide-[#e5e2dc] overflow-hidden rounded-md border border-[#e5e2dc] bg-white">
                {recordsBySystem.map((r: PackRecord) => (
                  <div key={`${r.system}-${r.table}-${r.record_id}`} className="p-4">
                    <div className="flex items-center gap-2 font-mono-data text-xs">
                      <span className="rounded bg-[#f3f1ec] px-1.5 py-0.5 font-medium text-[#16181d]">
                        {r.system}
                      </span>
                      <span className="text-[#747885]">{r.table}</span>
                      <span className="font-medium text-[#155e4b]">{r.record_id}</span>
                    </div>
                    <dl className="mt-2.5 grid gap-x-6 gap-y-1.5 text-xs sm:grid-cols-2">
                      {Object.entries(r.fields).map(([k, v]) => (
                        <div key={k} className={typeof v === "string" && v.length > 70 ? "sm:col-span-2" : ""}>
                          <dt className="font-mono-data text-[11px] text-[#747885]">{k}</dt>
                          <dd className="mt-0.5 whitespace-pre-wrap text-[#16181d]">
                            {v == null ? "—" : <HighlightRedactions text={String(v)} />}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "guards" && (
          <div className="space-y-5">
            {refusals.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#b42318]">
                  Guard Refusals ({refusals.length})
                </h3>
                <div className="divide-y divide-[#b42318]/15 overflow-hidden rounded-md border border-[#b42318]/25 bg-[#fef3f2]">
                  {refusals.map((r, i) => (
                    <div key={i} className="p-3.5 text-xs">
                      <div className="flex items-center justify-between font-mono-data">
                        <span className="font-semibold text-[#b42318]">
                          {r.agent} → {r.tool}
                        </span>
                        <span className="text-[#7a1b14]">{(r.duration_s * 1000).toFixed(0)} ms</span>
                      </div>
                      <p className="mt-1 font-mono-data text-[#7a1b14]">{r.text}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#747885]">
                  All Tool Calls ({detail.tools.length})
                </h3>
                <Link to={`/runs/${runId}/trace`} className="text-xs font-medium text-[#155e4b] hover:underline">
                  View OpenTelemetry trace →
                </Link>
              </div>
              <div className="overflow-x-auto rounded-md border border-[#e5e2dc] bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#e5e2dc] bg-[#faf9f6] text-[11px] uppercase tracking-wider text-[#747885]">
                    <tr>
                      <th className="px-3.5 py-2">Agent</th>
                      <th className="px-3.5 py-2">Tool</th>
                      <th className="px-3.5 py-2">Status</th>
                      <th className="px-3.5 py-2 text-right">Duration</th>
                      <th className="px-3.5 py-2">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5e2dc] font-mono-data">
                    {detail.tools.map((t, i) => (
                      <tr key={i} className={!t.ok ? "bg-[#fef3f2]/50" : ""}>
                        <td className="px-3.5 py-2 text-[#555966]">{t.agent}</td>
                        <td className="px-3.5 py-2 font-medium text-[#16181d]">{t.tool}</td>
                        <td className="px-3.5 py-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[11px] ${
                              t.ok
                                ? "bg-[#ecfdf5] text-[#157347]"
                                : "bg-[#fef3f2] font-medium text-[#b42318]"
                            }`}
                          >
                            {t.ok ? "ok" : t.error_kind ?? "error"}
                          </span>
                        </td>
                        <td className="px-3.5 py-2 text-right text-[#747885]">
                          {(t.duration_s * 1000).toFixed(0)}ms
                        </td>
                        <td className="max-w-md truncate px-3.5 py-2 text-[#555966]" title={t.text}>
                          {t.text}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {tab === "audit" && (
          <div className="overflow-x-auto rounded-md border border-[#e5e2dc] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5e2dc] bg-[#faf9f6] text-[11px] uppercase tracking-wider text-[#747885]">
                <tr>
                  <th className="px-3.5 py-2">#</th>
                  <th className="px-3.5 py-2">Time</th>
                  <th className="px-3.5 py-2">Actor</th>
                  <th className="px-3.5 py-2">Action</th>
                  <th className="px-3.5 py-2">Detail</th>
                  <th className="px-3.5 py-2">Pack Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e2dc] font-mono-data">
                {detail.audit.map((a) => (
                  <tr key={a.seq}>
                    <td className="px-3.5 py-2 text-[#747885]">{a.seq}</td>
                    <td className="whitespace-nowrap px-3.5 py-2 text-[#555966]">{a.at.slice(11, 19)}</td>
                    <td className="px-3.5 py-2 text-[#16181d]">{a.actor}</td>
                    <td className="px-3.5 py-2 font-medium text-[#155e4b]">{a.action}</td>
                    <td className="px-3.5 py-2 font-sans text-[#555966]">{a.detail}</td>
                    <td className="px-3.5 py-2 text-[#747885]">
                      {a.pack_hash ? a.pack_hash.slice(0, 12) + "…" : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
