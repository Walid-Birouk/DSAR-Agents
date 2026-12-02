import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, session, STATE_LABELS, type RunRow, type SessionInfo, type System } from "../api";

export default function Runs() {
  const [runs, setRuns] = useState<RunRow[]>([]);
  const [sys, setSys] = useState<System | null>(null);
  const [me, setMe] = useState<SessionInfo | null>(null);
  const [provider, setProvider] = useState("mistral");
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    api.runs().then(setRuns).catch(() => undefined);
    api.system().then(setSys).catch(() => undefined);
    session.info().then(setMe).catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveKey(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setMsg(null);
    try {
      await session.bringKey(provider, key.trim());
      setKey("");
      setMsg(`Session key active for ${provider} (held in memory for 1 hour).`);
      load();
    } catch (ex) {
      setErr((ex as Error).message);
    }
  }

  async function clearKey() {
    setErr(null);
    setMsg(null);
    await session.dropKey();
    setMsg("Session key cleared.");
    load();
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-8 sm:px-6">
      <header className="border-b border-[#e5e2dc] pb-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#155e4b]">Operations &amp; Runtime</p>
        <h1 className="font-serif-display mt-1 text-3xl font-semibold tracking-tight text-[#16181d]">
          Session Runs &amp; System Status
        </h1>
      </header>

      {/* System Metrics + BYOK */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-md border border-[#e5e2dc] bg-white p-5 lg:col-span-7">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#747885]">Desk Runtime</h2>
          {sys ? (
            <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-[#747885]">Mode</dt>
                <dd className="font-mono-data mt-0.5 text-sm font-semibold text-[#16181d]">
                  {sys.mode} ({sys.arm})
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#747885]">Policy</dt>
                <dd className="font-mono-data mt-0.5 text-sm font-semibold text-[#16181d]">
                  v{sys.policy_version}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#747885]">Daily Spend</dt>
                <dd className="font-mono-data mt-0.5 text-sm font-semibold text-[#16181d]">
                  ${sys.spent_today_usd.toFixed(4)} / ${sys.daily_cap_usd.toFixed(2)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#747885]">Runs Today</dt>
                <dd className="font-mono-data mt-0.5 text-sm font-semibold text-[#16181d]">
                  {sys.runs_today} ({sys.finished_today} done)
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#747885]">Blocked Attempts</dt>
                <dd className="font-mono-data mt-0.5 text-sm font-semibold text-[#b42318]">
                  {sys.attempts_blocked} / {sys.attempts}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#747885]">Success Rate</dt>
                <dd className="font-mono-data mt-0.5 text-sm font-semibold text-[#157347]">
                  {sys.success_rate != null ? `${(sys.success_rate * 100).toFixed(0)}%` : "—"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-sm text-[#747885]">Backend status unavailable.</p>
          )}
        </section>

        <section className="rounded-md border border-[#e5e2dc] bg-white p-5 lg:col-span-5">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[#747885]">
            Bring Your Own Key (Session Only)
          </h2>
          <p className="mt-1.5 text-xs text-[#555966]">
            Held in process memory for this browser session (max 1 hour). Never written to disk, logs, or traces.
          </p>
          {me?.own_key ? (
            <div className="mt-4 flex items-center justify-between rounded border border-[#157347]/25 bg-[#ecfdf5] px-3 py-2 text-xs text-[#157347]">
              <span>
                Active key: <strong className="font-mono-data">{me.own_key}</strong>
              </span>
              <button type="button" onClick={clearKey} className="font-medium underline">
                Remove
              </button>
            </div>
          ) : (
            <form onSubmit={saveKey} className="mt-3 space-y-2.5">
              <div className="flex gap-2">
                <select
                  aria-label="Provider"
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="rounded-md border border-[#e5e2dc] bg-[#faf9f6] px-2.5 py-1.5 text-xs"
                >
                  <option value="mistral">Mistral EU</option>
                  <option value="deepseek">DeepSeek</option>
                </select>
                <input
                  type="password"
                  aria-label="API Key"
                  required
                  minLength={16}
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder="Paste API key…"
                  className="min-w-0 flex-1 rounded-md border border-[#e5e2dc] bg-[#faf9f6] px-3 py-1.5 font-mono-data text-xs"
                />
                <button
                  type="submit"
                  className="rounded-md bg-[#155e4b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#104a3b]"
                >
                  Use key
                </button>
              </div>
            </form>
          )}
          {msg && <p className="mt-2 text-xs text-[#157347]">{msg}</p>}
          {err && (
            <p role="alert" className="mt-2 text-xs text-[#b42318]">
              {err}
            </p>
          )}
        </section>
      </div>

      {/* Session Runs Table */}
      <section className="space-y-3">
        <h2 className="font-serif-display text-xl font-semibold text-[#16181d]">
          Your Session Runs ({runs.length})
        </h2>
        {runs.length === 0 ? (
          <div className="rounded-md border border-[#e5e2dc] bg-white p-6 text-sm text-[#555966]">
            No runs yet.{" "}
            <Link to="/" className="font-medium text-[#155e4b] underline">
              Open the Desk
            </Link>{" "}
            to run a request.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border border-[#e5e2dc] bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e5e2dc] bg-[#faf9f6] text-[11px] uppercase tracking-wider text-[#747885]">
                <tr>
                  <th className="px-4 py-2.5">Case</th>
                  <th className="px-4 py-2.5">State</th>
                  <th className="px-4 py-2.5">Mode</th>
                  <th className="px-4 py-2.5 text-right">Cost</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e2dc] font-mono-data">
                {runs.map((r) => (
                  <tr key={r.run_id} className="hover:bg-[#faf9f6]">
                    <td className="px-4 py-2.5 font-semibold text-[#16181d]">{r.case_id}</td>
                    <td className="px-4 py-2.5 font-sans text-[#555966]">
                      {STATE_LABELS[r.state ?? ""] ?? r.status}
                    </td>
                    <td className="px-4 py-2.5 text-[#747885]">
                      {r.mode} · {r.arm}
                    </td>
                    <td className="px-4 py-2.5 text-right text-[#16181d]">${(r.cost_usd ?? 0).toFixed(4)}</td>
                    <td className="px-4 py-2.5 text-right font-sans">
                      <Link to={`/runs/${r.run_id}`} className="font-medium text-[#155e4b] hover:underline">
                        Open desk
                      </Link>
                      <span className="mx-2 text-[#e5e2dc]">|</span>
                      <Link to={`/runs/${r.run_id}/trace`} className="text-[#555966] hover:text-[#16181d]">
                        Trace
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
