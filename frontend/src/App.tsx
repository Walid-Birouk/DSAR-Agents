import { useEffect, useState } from "react";
import { Navigate, NavLink, Route, Routes } from "react-router-dom";
import { api, session, type SessionInfo, type System } from "./api";
import Desk from "./pages/Desk";
import Proof from "./pages/Proof";
import Runs from "./pages/Runs";
import Trace from "./pages/Trace";

const NAV = [
  { to: "/", label: "Desk", end: true },
  { to: "/proof", label: "Guard Proof", end: false },
  { to: "/runs", label: "Runs & System", end: false },
] as const;

export default function App() {
  const [sys, setSys] = useState<System | null>(null);
  const [me, setMe] = useState<SessionInfo | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    api
      .system()
      .then((s) => {
        setSys(s);
        setOffline(false);
      })
      .catch(() => setOffline(true));
    session.info().then(setMe).catch(() => undefined);
  }, []);

  const isLive = me?.own_key != null || sys?.mode === "live";

  return (
    <div className="min-h-screen flex flex-col bg-[#faf9f6] text-[#16181d]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-1.5 focus:text-sm focus:shadow"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 h-13 border-b border-[#e5e2dc] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <NavLink to="/" className="flex items-baseline gap-2.5 whitespace-nowrap">
              <span className="font-serif-display text-lg font-semibold tracking-tight text-[#16181d]">
                Article 15
              </span>
              <span className="hidden text-xs text-[#747885] xl:inline">DSAR Operations Desk</span>
            </NavLink>

            <nav aria-label="Primary" className="flex items-center gap-1">
              {NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors duration-150 ${
                      isActive
                        ? "bg-[#155e4b]/10 text-[#155e4b]"
                        : "text-[#555966] hover:bg-[#f3f1ec] hover:text-[#16181d]"
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 text-xs whitespace-nowrap">
            {offline ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e5e2dc] bg-[#f3f1ec] px-2.5 py-1 text-[#555966]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#747885]" />
                Static preview
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
                  isLive
                    ? "border-[#157347]/25 bg-[#ecfdf5] text-[#157347]"
                    : "border-[#e5e2dc] bg-[#f3f1ec] text-[#555966]"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${isLive ? "bg-[#157347]" : "bg-[#747885]"}`}
                />
                {me?.own_key ? `Live · BYOK (${me.own_key})` : isLive ? "Live · Mistral EU" : "Scripted demo"}
              </span>
            )}
            <span className="hidden rounded-full border border-[#e5e2dc] px-2.5 py-1 text-[#747885] lg:inline">
              Ferlane sandbox · fictional data only
            </span>
          </div>
        </div>
      </header>

      <main id="main" className="flex-1">
        <Routes>
          <Route path="/" element={<Desk />} />
          <Route path="/runs/:id" element={<Desk />} />
          <Route path="/runs/:id/trace" element={<Trace />} />
          <Route path="/proof" element={<Proof />} />
          <Route path="/runs" element={<Runs />} />
          {/* Legacy route aliases */}
          <Route path="/try" element={<Navigate to="/" replace />} />
          <Route path="/break" element={<Navigate to="/?filter=attacks" replace />} />
          <Route path="/story" element={<Navigate to="/proof" replace />} />
          <Route path="/evals" element={<Navigate to="/proof" replace />} />
          <Route path="/system" element={<Navigate to="/runs" replace />} />
        </Routes>
      </main>

      <footer className="border-t border-[#e5e2dc] bg-white px-4 py-2.5 text-xs text-[#747885] sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2">
          <span>
            Fictional merchant (Ferlane). Do not submit real personal data. Demonstration only, not legal advice.
          </span>
          <span className="font-mono-data">
            Anonymous session · auto-purged after 24h {sys ? `· policy v${sys.policy_version}` : ""}
          </span>
        </div>
      </footer>
    </div>
  );
}
