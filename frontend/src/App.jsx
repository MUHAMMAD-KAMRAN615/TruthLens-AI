import { useCallback, useEffect, useState } from "react";
import { RefreshCw, WifiOff, Sun, Moon, LogOut } from "lucide-react";
import { useOverview } from "./hooks/useOverview";
import { useTheme } from "./hooks/useTheme";
import Sidebar, { NAV_ITEMS, TruthLensLogo } from "./components/Sidebar";
import AuthScreen from "./components/AuthScreen";
import DashboardView from "./views/DashboardView";
import AnalyzerView from "./views/AnalyzerView";
import HistoryView from "./views/HistoryView";
import AnalyticsView from "./views/AnalyticsView";
import ProfileView from "./views/ProfileView";
import AdminView from "./views/AdminView";
import { getCurrentUser, getToken, logout } from "./api/client";

function AuthenticatedApp({
  user,
  onLogout,
  onUserUpdated,
  onRefreshUser,
  isDark,
  toggleTheme,
}) {
  const [tab, setTab] = useState("dashboard");
  const [analyzerSeed, setAnalyzerSeed] = useState({
    mode: "text",
    text: "",
    autoRun: false,
    nonce: 0,
  });

  const { health, isOnline, analytics, history, loading, error, refresh } =
    useOverview(100);

  const handleCheckComplete = useCallback(() => {
    refresh();
    onRefreshUser();
  }, [refresh, onRefreshUser]);

  const handleManualRefresh = () => {
    refresh();
    onRefreshUser();
  };

  const handleStartCheck = (mode) => {
    setAnalyzerSeed((prev) => ({
      mode,
      text: "",
      autoRun: false,
      nonce: prev.nonce + 1,
    }));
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
  const isAdmin = user.role === "admin";
  const quotaLabel = isAdmin
    ? `${user.daily_used ?? 0} / Unlimited`
    : `${user.daily_used ?? 0} / ${user.daily_limit ?? 20} today`;

  return (
    <div className="flex min-h-screen bg-[#dce7f3] text-slate-900 transition-colors dark:bg-[#09111f] dark:text-slate-100">
      <Sidebar
        activeTab={tab}
        onSelectTab={setTab}
        isOnline={isOnline}
        modelCount={health?.loaded_models?.length || 0}
        isDark={isDark}
        onToggleTheme={toggleTheme}
        isAdmin={isAdmin}
        quotaLabel={quotaLabel}
      />

      <div className="flex min-w-0 flex-1 flex-col">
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
                onClick={handleManualRefresh}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c6d6e8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:opacity-50 dark:border-[#223352] dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-[#1a2b4a]"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Refresh</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c6d6e8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-[#223352] dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Log out ({user.username})</span>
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
                <WifiOff
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold">Backend server is offline</p>
                  <p className="mt-0.5 text-xs opacity-90">
                    {error || "Start FastAPI at http://127.0.0.1:8000 and click Refresh."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleManualRefresh}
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
              onCheckComplete={handleCheckComplete}
            />
          )}

          {tab === "history" && (
            <HistoryView history={history} onRefresh={refresh} />
          )}

          {tab === "analytics" && (
            <AnalyticsView analytics={analytics} isDark={isDark} />
          )}

          {tab === "profile" && (
            <ProfileView user={user} onUserUpdated={onUserUpdated} />
          )}

          {tab === "admin" && isAdmin && (
            <AdminView currentUserId={user.id} />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const refreshUser = useCallback(() => {
    getCurrentUser()
      .then((u) => setUser(u))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onUnauthorized = () => setUser(null);
    window.addEventListener("truthlens:unauthorized", onUnauthorized);

    if (!getToken()) {
      setAuthChecked(true);
    } else {
      getCurrentUser()
        .then((u) => setUser(u))
        .catch(() => setUser(null))
        .finally(() => setAuthChecked(true));
    }

    return () =>
      window.removeEventListener("truthlens:unauthorized", onUnauthorized);
  }, []);

  if (!authChecked) return null;

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={(u) => {
          setUser(u);
          refreshUser();
        }}
      />
    );
  }

  return (
    <AuthenticatedApp
      key={user.id}
      user={user}
      isDark={isDark}
      toggleTheme={toggleTheme}
      onUserUpdated={setUser}
      onRefreshUser={refreshUser}
      onLogout={() => {
        logout();
        setUser(null);
      }}
    />
  );
}