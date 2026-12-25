import { useState } from "react";
import { RefreshCw, WifiOff, Sun, Moon } from "lucide-react";
import { useOverview } from "./hooks/useOverview";
import { useTheme } from "./hooks/useTheme";
import Sidebar, { NAV_ITEMS, TruthLensLogo } from "./components/Sidebar";
import DashboardView from "./views/DashboardView";
import AnalyzerView from "./views/AnalyzerView";
import HistoryView from "./views/HistoryView";
import AnalyticsView from "./views/AnalyticsView";

export default function App() {
  const [tab, setTab] = useState("dashboard");
  const [analyzerSeed, setAnalyzerSeed] = useState({
    mode: "text",
    text: "",
    autoRun: false,
    nonce: 0,
  });

  const { isDark, toggleTheme } = useTheme();
  const { health, isOnline, analytics, history, loading, error, refresh } =
    useOverview(100);

  const handleStartCheck = (mode) => {
    setAnalyzerSeed((prev) => ({ mode, text: "", autoRun: false, nonce: prev.nonce + 1 }));
    setTab("analyzer");
  };

  const handleVerifyHeadline = (headlineText) => {
    setAnalyzerSeed((prev) => ({
      mode: "text",
      text: headlineText,
      autoRun: true,
      nonce: prev.nonce + 1,
    }));
    setTab("analyzer");
  };

  const currentNav = NAV_ITEMS.find((item) => item.id === tab);

  return (
    <div className="flex min-h-screen bg-[#dce7f3] text-slate-900 transition-colors dark:bg-[#09111f] dark:text-slate-100">
      <Sidebar
        activeTab={tab}
        onSelectTab={setTab}
        isOnline={isOnline}
        modelCount={health?.loaded_models?.length || 0}
        isDark={isDark}
        onToggleTheme={toggleTheme}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Tinted Top Bar (Non-white surface to preserve 30% white budget) */}
        <header className="sticky top-0 z-20 border-b border-[#c6d6e8] bg-[#e8f0f9]/95 backdrop-blur-md dark:border-[#1e2d45] dark:bg-[#0d182b]/95">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3">
              <div className="lg:hidden">
                <TruthLensLogo />
              </div>
              <h1 className="hidden text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 lg:block">
                {currentNav?.label || "Dashboard"}
              </h1>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? "Switch to light mode" : "Switch to night mode"}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c6d6e8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-[#223352] dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-[#1a2b4a]"
              >
                {isDark ? (
                  <>
                    <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    <span className="hidden sm:inline">Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span className="hidden sm:inline">Night</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={refresh}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c6d6e8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 dark:border-[#223352] dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-[#1a2b4a]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">
          {!loading && !isOnline && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <div className="flex items-start gap-2.5">
                <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Backend server is offline</p>
                  <p className="mt-0.5 text-xs opacity-90">
                    {error || "Start FastAPI at http://127.0.0.1:8000 and click Refresh."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={refresh}
                className="rounded-xl border border-amber-400 bg-white px-3.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 dark:bg-[#132038] dark:text-amber-200"
              >
                Retry
              </button>
            </div>
          )}

          {tab === "dashboard" && (
            <DashboardView
              analytics={analytics}
              history={history}
              isDark={isDark}
              onStartCheck={handleStartCheck}
              onVerifyHeadline={handleVerifyHeadline}
              onViewHistory={() => setTab("history")}
            />
          )}

          {tab === "analyzer" && (
            <AnalyzerView
              key={analyzerSeed.nonce}
              initialMode={analyzerSeed.mode}
              initialText={analyzerSeed.text}
              autoRun={analyzerSeed.autoRun}
              isOnline={isOnline}
              isDark={isDark}
              onCheckComplete={refresh}
            />
          )}

          {tab === "history" && (
            <HistoryView history={history} onRefresh={refresh} />
          )}

          {tab === "analytics" && (
            <AnalyticsView analytics={analytics} isDark={isDark} />
          )}
        </main>
      </div>
    </div>
  );
}