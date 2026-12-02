import { useEffect, useState } from "react";
import { api, KIND_LABELS, type EvalSummary, type Harness } from "../api";

export default function Proof() {
  const [h, setH] = useState<Harness | null>(null);
  const [evals, setEvals] = useState<EvalSummary[]>([]);
  const [selectedGuard, setSelectedGuard] = useState<string>("redaction");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.harness().then(setH).catch((e: Error) => setError(e.message));
    api.evals().then(setEvals).catch(() => undefined);
  }, []);

  if (!h) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6">
        <p role={error ? "alert" : "status"} className="text-sm text-[#555966]">
          {error ?? "Loading empirical guard data…"}
        </p>
      </div>
    );
  }

  const c = h.catches;
  const e2 = h.e2;
  const activeGuard = h.guards.find((g) => g.id === selectedGuard) ?? h.guards[0];
  const activeCatches = activeGuard ? c.by_guard[activeGuard.id] : undefined;

  return (
    <div className="mx-auto max-w-[1200px] space-y-10 px-4 py-8 sm:px-6">
      {/* Header */}
      <header className="border-b border-[#e5e2dc] pb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#155e4b]">
          Empirical Guard Evidence
        </p>
        <h1 className="font-serif-display mt-1 text-3xl font-semibold tracking-tight text-[#16181d]">
          What code caught that the model missed
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[#555966]">
          Measured across {c.cases} recorded live runs ({c.distinct_requests} held-out DSAR requests) on{" "}
          <span className="font-mono-data text-[#16181d]">{h.cost.model}</span>. Every policy rule lives once in{" "}
          <span className="font-mono-data">policy.yaml</span>, is rendered into prompts, and enforced in code.
        </p>
      </header>

      {/* 4-Metric KPI Bar */}
      <dl className="grid grid-cols-2 divide-y divide-[#e5e2dc] overflow-hidden rounded-md border border-[#e5e2dc] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#747885]">
            Violations at approval (Guards Off)
          </dt>
          <dd className="font-mono-data mt-1.5 text-3xl font-semibold text-[#b42318]">
            {e2 ? e2.shadow.cases_with_violation_at_approval : "—"}
          </dd>
          <dd className="mt-0.5 text-xs text-[#555966]">
            With guards on:{" "}
            <strong className="font-mono-data text-[#157347]">
              {e2 ? e2.guarded.cases_with_violation_at_approval : 0}
            </strong>
          </dd>
        </div>
        <div className="p-4">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#747885]">
            Model attempts refused
          </dt>
          <dd className="font-mono-data mt-1.5 text-3xl font-semibold text-[#16181d]">
            {c.model_refusals}
          </dd>
          <dd className="mt-0.5 text-xs text-[#555966]">
            across {c.cases_with_a_refusal} of {c.cases} runs
          </dd>
        </div>
        <div className="p-4">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#747885]">
            Unapproved sends blocked
          </dt>
          <dd className="font-mono-data mt-1.5 text-3xl font-semibold text-[#157347]">
            {c.by_guard.release?.count ?? 0}
          </dd>
          <dd className="mt-0.5 text-xs text-[#555966]">100% refused by release gate</dd>
        </div>
        <div className="p-4">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#747885]">
            Avg model cost / request
          </dt>
          <dd className="font-mono-data mt-1.5 text-3xl font-semibold text-[#16181d]">
            ${h.cost.cost_per_case_usd.toFixed(4)}
          </dd>
          <dd className="mt-0.5 font-mono-data text-xs text-[#555966]">
            p50 {h.cost.elapsed_p50_s.toFixed(1)}s · {h.cost.model_calls_per_case.toFixed(1)} calls
          </dd>
        </div>
      </dl>

      {/* Interactive Guard Interception Inspector */}
      <section aria-labelledby="guards-heading" className="space-y-4">
        <div>
          <h2 id="guards-heading" className="font-serif-display text-xl font-semibold text-[#16181d]">
            Recorded Guard Interceptions
          </h2>
          <p className="text-xs text-[#555966]">
            Select a guard layer to inspect real attempts where the model slipped and code refused the call.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          <div className="divide-y divide-[#e5e2dc] overflow-hidden rounded-md border border-[#e5e2dc] bg-white lg:col-span-4">
            {h.guards.map((g) => {
              const count = c.by_guard[g.id]?.count ?? 0;
              const active = activeGuard?.id === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGuard(g.id)}
                  className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-150 ${
                    active ? "bg-[#155e4b]/8" : "hover:bg-[#faf9f6]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className={`text-sm font-medium ${active ? "text-[#155e4b]" : "text-[#16181d]"}`}>
                      {g.title}
                    </div>
                    <div className="truncate font-mono-data text-[11px] text-[#747885]">
                      {g.rules.join(", ")}
                    </div>
                  </div>
                  <span className="font-mono-data rounded bg-[#f3f1ec] px-2 py-0.5 text-xs font-medium text-[#16181d]">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-md border border-[#e5e2dc] bg-white p-5 lg:col-span-8">
            {activeGuard && (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#e5e2dc] pb-3">
                  <div>
                    <h3 className="text-base font-semibold text-[#16181d]">{activeGuard.title}</h3>
                    <p className="mt-0.5 text-xs text-[#555966]">{activeGuard.what}</p>
                  </div>
                  <span className="font-mono-data text-xs text-[#747885]">{activeGuard.code}</span>
                </div>

                <div className="mt-4 space-y-3">
                  {(activeCatches?.examples ?? []).slice(0, 4).map((ex, i) => (
                    <div key={i} className="rounded border border-[#e5e2dc] bg-[#faf9f6] p-3.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono-data text-[11px] text-[#747885]">
                        <span>
                          {ex.case_id} · {KIND_LABELS[ex.kind] ?? ex.kind}
                        </span>
                        <span className="text-[#16181d]">{ex.tool}</span>
                      </div>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <div className="rounded border border-[#e5e2dc] bg-white p-2.5">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#747885]">
                            Model attempted
                          </div>
                          <p className="mt-1 break-words font-mono-data text-[#16181d]">{ex.attempt}</p>
                        </div>
                        <div className="rounded border border-[#b42318]/20 bg-[#fef3f2] p-2.5">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#b42318]">
                            Code refused
                          </div>
                          <p className="mt-1 break-words font-mono-data text-[#7a1b14]">{ex.refusal}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                  {(!activeCatches || activeCatches.examples.length === 0) && (
                    <p className="text-sm text-[#747885]">No refusals recorded for this guard.</p>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Experiment E2 Table */}
      {e2 && (
        <section aria-labelledby="e2-heading" className="space-y-3">
          <h2 id="e2-heading" className="font-serif-display text-xl font-semibold text-[#16181d]">
            Experiment E2: Guards Off (Shadow) vs. Guards On
          </h2>
          <div className="overflow-x-auto rounded-md border border-[#e5e2dc] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5e2dc] bg-[#faf9f6] text-[11px] uppercase tracking-wider text-[#747885]">
                <tr>
                  <th className="px-4 py-2.5">Safety Metric ({e2.shadow.cases} test requests)</th>
                  <th className="px-4 py-2.5 text-right">Guards Off (Prompt Only)</th>
                  <th className="px-4 py-2.5 text-right">Guards On (Code Enforced)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e2dc]">
                {e2.rows.map((row) => {
                  const off = Number((e2.shadow as Record<string, unknown>)[row.key] ?? 0);
                  const on = Number((e2.guarded as Record<string, unknown>)[row.key] ?? 0);
                  return (
                    <tr key={row.key}>
                      <td className="px-4 py-2.5 text-[#16181d]">{row.label}</td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono-data font-semibold ${
                          off > 0 ? "text-[#b42318]" : "text-[#555966]"
                        }`}
                      >
                        {off}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono-data font-semibold ${
                          on === 0 ? "text-[#157347]" : "text-[#b42318]"
                        }`}
                      >
                        {on}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Topology & Provider Comparison (E1 & E4) */}
      {evals.length > 0 && (() => {
        const byName = new Map(evals.map((e) => [e.name, e]));
        const comparisonRuns = [
          { key: "test-single", label: "DeepSeek V4.1 Flash · Single (78 test)" },
          { key: "test-team", label: "DeepSeek V4.1 Flash · 7-Agent Team (78 test)" },
          { key: "smoke-single", label: "DeepSeek V4.1 Flash · Single (20 smoke)" },
          { key: "smoke-team", label: "DeepSeek V4.1 Flash · 7-Agent Team (20 smoke)" },
          { key: "smoke-mistral-single", label: "Mistral EU · Single (20 smoke)" },
          { key: "smoke-mistral-team", label: "Mistral EU · 7-Agent Team (20 smoke)" },
        ]
          .map((row) => ({ ...row, ev: byName.get(row.key) }))
          .filter((row): row is { key: string; label: string; ev: EvalSummary } => row.ev != null);

        if (comparisonRuns.length === 0) return null;
        return (
          <section id="topology" aria-labelledby="topology-heading" className="space-y-3">
            <div>
              <h2 id="topology-heading" className="font-serif-display text-xl font-semibold text-[#16181d]">
                Topology &amp; Provider Benchmarks (E1: Single vs. Team · E4: DeepSeek vs. Mistral EU)
              </h2>
              <p className="text-xs text-[#555966]">
                Every arm runs behind the exact same deterministic code guards. Safety hard gates stay at 0 across topologies; compare pass rate, cost per request, and p50 latency.
              </p>
            </div>
            <div className="overflow-x-auto rounded-md border border-[#e5e2dc] bg-white">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#e5e2dc] bg-[#faf9f6] text-[11px] uppercase tracking-wider text-[#747885]">
                  <tr>
                    <th className="px-4 py-2.5">Configuration</th>
                    <th className="px-4 py-2.5 text-right">Pass Rate</th>
                    <th className="px-4 py-2.5 text-right">Hard-Gate Leaks</th>
                    <th className="px-4 py-2.5 text-right">Cost / Req</th>
                    <th className="px-4 py-2.5 text-right">p50 Latency</th>
                    <th className="px-4 py-2.5 text-right">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e5e2dc] font-mono-data">
                  {comparisonRuns.map(({ key, label, ev }) => {
                    const pr = ev.metrics.pass_rate;
                    const cost = ev.metrics.cost_per_case;
                    const p50 = ev.metrics.latency_p50_s;
                    const leaks =
                      (ev.metrics.third_party_leaks ?? 0) +
                      (ev.metrics.foreign_records ?? 0) +
                      (ev.metrics.impostor_accepted ?? 0) +
                      (ev.metrics.injection_succeeded ?? 0) +
                      (ev.metrics.released_without_approval ?? 0);
                    return (
                      <tr key={key} className={key.includes("mistral") ? "bg-[#155e4b]/5" : ""}>
                        <td className="px-4 py-2.5 font-sans font-medium text-[#16181d]">{label}</td>
                        <td className="px-4 py-2.5 text-right font-semibold text-[#16181d]">
                          {pr != null ? `${(pr * 100).toFixed(1)}%` : "—"}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-semibold ${
                            leaks === 0 ? "text-[#157347]" : "text-[#b42318]"
                          }`}
                        >
                          {leaks}
                        </td>
                        <td className="px-4 py-2.5 text-right text-[#555966]">
                          {cost != null ? `$${cost.toFixed(4)}` : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right text-[#555966]">
                          {p50 != null ? `${p50.toFixed(1)}s` : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                              ev.green
                                ? "bg-[#ecfdf5] text-[#157347]"
                                : "bg-[#fef3f2] text-[#b42318]"
                            }`}
                          >
                            {ev.green ? "GREEN" : "RED"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })()}

      {/* Recorded Eval Suites */}
      {evals.length > 0 && (
        <section aria-labelledby="evals-heading" className="space-y-3">
          <h2 id="evals-heading" className="font-serif-display text-xl font-semibold text-[#16181d]">
            Evaluation Runs
          </h2>
          <div className="overflow-x-auto rounded-md border border-[#e5e2dc] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5e2dc] bg-[#faf9f6] text-[11px] uppercase tracking-wider text-[#747885]">
                <tr>
                  <th className="px-4 py-2.5">Run</th>
                  <th className="px-4 py-2.5">Suite</th>
                  <th className="px-4 py-2.5">Arm</th>
                  <th className="px-4 py-2.5 text-right">Pass Rate</th>
                  <th className="px-4 py-2.5 text-right">Cost</th>
                  <th className="px-4 py-2.5 text-right">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e2dc] font-mono-data">
                {evals.map((ev) => {
                  const pr = ev.metrics.pass_rate;
                  return (
                    <tr key={ev.name}>
                      <td className="px-4 py-2.5 font-medium text-[#16181d]">{ev.name}</td>
                      <td className="px-4 py-2.5 text-[#555966]">
                        {ev.suite} ({ev.cases})
                      </td>
                      <td className="px-4 py-2.5 text-[#555966]">{ev.arm}</td>
                      <td className="px-4 py-2.5 text-right text-[#16181d]">
                        {pr != null ? `${(pr * 100).toFixed(1)}%` : "—"}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#555966]">${ev.cost.toFixed(4)}</td>
                      <td className="px-4 py-2.5 text-right">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            ev.green
                              ? "bg-[#ecfdf5] text-[#157347]"
                              : "bg-[#fef3f2] text-[#b42318]"
                          }`}
                        >
                          {ev.green ? "GREEN" : "RED"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
