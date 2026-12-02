import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, type Span } from "../api";

export default function Trace() {
  const { id = "" } = useParams();
  const [spans, setSpans] = useState<Span[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.trace(id).then(setSpans).catch((e: Error) => setError(e.message));
  }, [id]);

  const byId = new Map(spans.map((s) => [s.span_id, s]));
  function depth(s: Span): number {
    let d = 0;
    let cur: Span | undefined = s;
    while (cur?.parent_id && byId.has(cur.parent_id) && d < 8) {
      cur = byId.get(cur.parent_id);
      d += 1;
    }
    return d;
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#e5e2dc] pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#155e4b]">
            PII-Free OpenTelemetry Trace
          </p>
          <h1 className="font-serif-display mt-1 text-2xl font-semibold text-[#16181d]">
            Span Waterfall · <span className="font-mono-data text-lg">{id.slice(0, 12)}</span>
          </h1>
          <p className="mt-1 text-xs text-[#555966]">
            Identifiers are keyed HMAC hashes; all attribute values pass the PII scrubber.
          </p>
        </div>
        <Link
          to={`/runs/${id}`}
          className="rounded-md border border-[#e5e2dc] bg-white px-3.5 py-1.5 text-xs font-medium text-[#16181d] hover:bg-[#f3f1ec]"
        >
          ← Back to Case Workbench
        </Link>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-[#b42318]/30 bg-[#fef3f2] p-3 text-sm text-[#b42318]">
          {error}
        </p>
      )}

      <div className="divide-y divide-[#e5e2dc] overflow-hidden rounded-md border border-[#e5e2dc] bg-white">
        {spans.length === 0 && !error ? (
          <p className="p-6 text-sm text-[#747885]">No spans recorded yet.</p>
        ) : (
          spans.map((s) => {
            const isErr = s.status !== "UNSET" && s.status !== "OK";
            return (
              <div
                key={s.span_id}
                style={{ paddingLeft: `${16 + depth(s) * 20}px` }}
                className={`py-2.5 pr-4 text-xs ${isErr ? "bg-[#fef3f2]/50" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono-data">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${isErr ? "bg-[#b42318]" : "bg-[#155e4b]"}`}
                    />
                    <span className="font-semibold text-[#16181d]">{s.name}</span>
                    {Boolean(s.attributes.agent) && (
                      <span className="rounded bg-[#f3f1ec] px-1.5 py-0.5 text-[11px] text-[#555966]">
                        {String(s.attributes.agent)}
                      </span>
                    )}
                    {Boolean(s.attributes.tool) && (
                      <span className="text-[#155e4b]">{String(s.attributes.tool)}</span>
                    )}
                  </div>
                  <span className="text-[#747885]">{s.duration_ms.toFixed(1)} ms</span>
                </div>
                {Object.keys(s.attributes).length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono-data text-[11px] text-[#747885]">
                    {Object.entries(s.attributes)
                      .filter(([k]) => !["event.schema", "agent", "tool"].includes(k))
                      .map(([k, v]) => (
                        <span key={k}>
                          {k}=<span className="text-[#555966]">{String(v)}</span>
                        </span>
                      ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
