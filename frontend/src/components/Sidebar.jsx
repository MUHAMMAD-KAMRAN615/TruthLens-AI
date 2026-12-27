import {
  LayoutDashboard,
  ScanSearch,
  History as HistoryIcon,
  BarChart3,
  User as UserIcon,
  ShieldAlert,
  Sun,
  Moon,
} from "lucide-react";

export const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "analyzer", label: "Analyzer", icon: ScanSearch },
  { id: "history", label: "History", icon: HistoryIcon },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "profile", label: "Profile", icon: UserIcon },
  { id: "admin", label: "Admin", icon: ShieldAlert, adminOnly: true },
];

export function TruthLensLogo({ lightText = false }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
        <svg
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" />
          <circle cx="12" cy="11" r="2.75" />
          <path d="M14 13l2 2" />
        </svg>
      </div>
      <div className="min-w-0">
        <p
          className={`text-base font-extrabold leading-tight tracking-tight ${
            lightText ? "text-white" : "text-slate-900 dark:text-slate-100"
          }`}
        >
          TruthLens{" "}
          <span
            className={
              lightText ? "text-sky-400" : "text-blue-600 dark:text-sky-400"
            }
          >
            AI
          </span>
        </p>
        <p
          className={`text-[11px] font-medium ${
            lightText
              ? "text-slate-300"
              : "text-slate-500 dark:text-slate-400"
          }`}
        >
          Media Verification
        </p>
      </div>
    </div>
  );
}

export default function Sidebar({
  activeTab,
  onSelectTab,
  isOnline,
  modelCount,
  isDark,
  onToggleTheme,
  isAdmin = false,
  quotaLabel = "",
}) {
  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  return (
    <>
      {/* Desktop Deep Navy Sidebar (Tinted surface — keeps page ~30% white) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-800/80 bg-[#0f2544] px-4 py-5 text-slate-200 dark:border-[#1e2d45] dark:bg-[#0d182b] lg:flex">
        <div className="mb-8 px-2">
          <TruthLensLogo lightText />
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1.5">
          {visibleNav.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? "page" : undefined}
                className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  active
                    ? "bg-blue-600 text-white shadow-xs"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 ${active ? "text-white" : "text-slate-400"}`}
                    aria-hidden="true"
                  />
                  {label}
                </span>
                {active && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-sky-200"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Night Mode Toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          className="mb-3 flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <span className="flex items-center gap-2.5">
            {isDark ? (
              <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-sky-300" aria-hidden="true" />
            )}
            {isDark ? "Switch to Light Mode" : "Switch to Night Mode"}
          </span>
        </button>

        {/* API Status & Quota Card */}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <span
              className={`h-2 w-2 rounded-full ${isOnline ? "bg-emerald-400" : "bg-red-400"}`}
              aria-hidden="true"
            />
            {isOnline ? "API Online" : "API Offline"}
          </div>
          <p className="mt-1 text-[11px] text-slate-300">
            {isOnline
              ? `${modelCount || 0} detection engines loaded`
              : "Start FastAPI on port 8000"}
          </p>
          {quotaLabel && (
            <p className="mt-1 text-[11px] font-medium text-sky-300">
              Quota: {quotaLabel}
            </p>
          )}
        </div>
      </aside>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#c6d6e8] bg-[#e8f0f9]/95 backdrop-blur-md dark:border-[#1e2d45] dark:bg-[#0d182b]/95 lg:hidden"
      >
        <div className="mx-auto grid max-w-lg auto-cols-fr grid-flow-col">
          {visibleNav.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={active ? "page" : undefined}
                className={`flex min-w-0 flex-col items-center justify-center gap-1 px-1 py-2.5 text-[10px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600 sm:text-[11px] ${
                  active
                    ? "text-blue-700 dark:text-sky-400"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}