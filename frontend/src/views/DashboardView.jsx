import { useMemo } from "react";
import {
  FileText,
  Video,
  ArrowRight,
  BarChart2,
  Inbox,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  HelpCircle,
  Layers,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import VerdictBadge from "../components/VerdictBadge";
import LiveHeadlinesChallenge from "../components/LiveHeadlinesChallenge";
import { formatPercent } from "../utils/verdict";

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function buildFallback7Days(history = []) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const buckets = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    buckets.push({ date: d.toISOString().slice(0, 10), label: DAY_LABELS[d.getDay()], count: 0 });
  }
  for (const item of history) {
    const key = String(item?.created_at || "").slice(0, 10);
    const hit = buckets.find((b) => b.date === key);
    if (hit) hit.count += 1;
  }
  return buckets;
}

export default function DashboardView({
  analytics,
  history = [],
  isDark = false,
  onStartCheck,
  onVerifyHeadline,
  onViewHistory,
}) {
  const byVerdict = analytics?.by_verdict || {};
  const total = analytics?.total_checks ?? 0;
  const realCount = byVerdict.REAL ?? 0;
  const fakeCount = byVerdict.FAKE ?? 0;
  const sceneAiCount = byVerdict.SCENE_SUSPECTED_AI ?? 0;
  const unverifiedCount = byVerdict.UNVERIFIED ?? 0;

  const shareText = (count) =>
    total > 0 ? `${((count / total) * 100).toFixed(1)}% of total` : "No checks yet";
  const shareWidth = (count) => (total > 0 ? `${Math.round((count / total) * 100)}%` : "0%");

  const dailyData = useMemo(() => {
    if (analytics?.daily_checks?.length > 0) return analytics.daily_checks;
    return buildFallback7Days(history);
  }, [analytics?.daily_checks, history]);

  const weekTotal = dailyData.reduce((sum, d) => sum + Number(d.count || 0), 0);
  const axisColor = isDark ? "#94a3b8" : "#475569";
  const gridColor = isDark ? "#1e2d45" : "#d7e3f1";

  const cards = [
    {
      label: "Total checks",
      value: total,
      sub:
        total > 0
          ? `${analytics?.by_modality?.text ?? 0} text · ${analytics?.by_modality?.video ?? 0} video`
          : "No checks recorded",
      icon: Layers,
      iconTone: "text-blue-700 bg-blue-100 dark:text-sky-300 dark:bg-sky-500/20",
      valueTone: "text-slate-900 dark:text-slate-100",
      barColor: "bg-blue-600",
      barWidth: total > 0 ? "100%" : "0%",
    },
    {
      label: "Likely real",
      value: realCount,
      sub: shareText(realCount),
      icon: CheckCircle2,
      iconTone: "text-emerald-700 bg-emerald-100 dark:text-emerald-300 dark:bg-emerald-500/20",
      valueTone: "text-emerald-700 dark:text-emerald-400",
      barColor: "bg-emerald-600",
      barWidth: shareWidth(realCount),
    },
    {
      label: "Likely fake",
      value: fakeCount,
      sub: shareText(fakeCount),
      icon: AlertTriangle,
      iconTone: "text-red-700 bg-red-100 dark:text-red-300 dark:bg-red-500/20",
      valueTone: "text-red-700 dark:text-red-400",
      barColor: "bg-red-600",
      barWidth: shareWidth(fakeCount),
    },
    {
      label: "Scene suspected AI",
      value: sceneAiCount,
      sub: shareText(sceneAiCount),
      icon: Sparkles,
      iconTone: "text-violet-700 bg-violet-100 dark:text-violet-300 dark:bg-violet-500/20",
      valueTone: "text-violet-700 dark:text-violet-400",
      barColor: "bg-violet-600",
      barWidth: shareWidth(sceneAiCount),
    },
    {
      label: "Couldn't verify",
      value: unverifiedCount,
      sub: shareText(unverifiedCount),
      icon: HelpCircle,
      iconTone: "text-amber-700 bg-amber-100 dark:text-amber-300 dark:bg-amber-500/20",
      valueTone: "text-amber-700 dark:text-amber-400",
      barColor: "bg-amber-500",
      barWidth: shareWidth(unverifiedCount),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Navy Welcome Banner */}
      <section className="rounded-3xl border border-slate-800 bg-[#0f2544] p-6 text-white shadow-sm dark:border-[#1e2d45] dark:bg-[#10203a] sm:p-8">
        <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
          TruthLens AI Workspace
        </p>
        <h2 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
          Verify news claims and deepfake videos with clear evidence
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
          Analyze English or Urdu text alongside live news sources, or inspect videos
          for facial manipulation and AI-generated full-frame patterns.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onStartCheck("text")}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            Analyze Text
          </button>
          <button
            type="button"
            onClick={() => onStartCheck("video")}
            className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <Video className="h-4 w-4" aria-hidden="true" />
            Analyze Video
          </button>
        </div>
      </section>

      {/* 5 Strictly-Summing Metric Cards */}
      <section aria-label="Verification totals">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="flex flex-col justify-between rounded-2xl border border-[#c6d6e8] bg-white p-4 shadow-2xs dark:border-[#223352] dark:bg-[#132038]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {card.label}
                  </span>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${card.iconTone}`}>
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </div>

                <div className="mt-3">
                  <p className={`text-2xl font-extrabold tabular-nums sm:text-3xl ${card.valueTone}`}>
                    {card.value}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {card.sub}
                  </p>
                </div>

                <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#e2ecf7] dark:bg-[#0f1a2e]">
                  <div className={`h-full rounded-full transition-all ${card.barColor}`} style={{ width: card.barWidth }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 7-Day Activity Chart BESIDE Scrolling Live Headlines Challenge */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="flex flex-col justify-between rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6 lg:col-span-7">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              7-day activity
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {weekTotal > 0
                ? `${weekTotal} check${weekTotal === 1 ? "" : "s"} completed in the last 7 days`
                : "Daily verification volume"}
            </p>
          </div>

          {weekTotal === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d6e8] bg-[#eef4fb] px-4 text-center dark:border-[#223352] dark:bg-[#0f1a2e]">
              <BarChart2 className="h-7 w-7 text-slate-400" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                No activity in the last 7 days
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Verify a headline on the right or upload a video to see your chart populate.
              </p>
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: axisColor }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: axisColor }} />
                  <Tooltip
                    cursor={{ fill: isDark ? "#192844" : "#e8f0f9" }}
                    formatter={(value) => [`${value}`, "Checks"]}
                    labelFormatter={(_, payload) => payload?.[0]?.payload?.date || ""}
                    contentStyle={{
                      borderRadius: "10px",
                      backgroundColor: isDark ? "#0d182b" : "#ffffff",
                      borderColor: isDark ? "#223352" : "#cbd5e1",
                      color: isDark ? "#f1f5f9" : "#0f172a",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" fill="#2563eb" radius={[8, 8, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <div className="lg:col-span-5">
          <LiveHeadlinesChallenge onVerifyHeadline={onVerifyHeadline} />
        </div>
      </div>

      {/* Latest Results (Tinted Panel Shell to keep page ~30% white) */}
      <section className="rounded-2xl border border-[#c6d6e8] bg-[#eef4fb] p-5 dark:border-[#223352] dark:bg-[#0f1a2e] sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Latest results
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Most recent saved verifications from your database
            </p>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onViewHistory}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-sky-400"
            >
              View full history
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d6e8] bg-white/60 px-4 py-10 text-center dark:border-[#223352] dark:bg-[#132038]/60">
            <Inbox className="h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              No checks yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Completed text and video analyses will appear here automatically.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {history.slice(0, 6).map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c6d6e8] bg-white px-4 py-3 dark:border-[#223352] dark:bg-[#132038]"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eef4fb] text-slate-600 dark:bg-[#0f1a2e] dark:text-slate-300">
                    {item.modality === "video" ? (
                      <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {item.input_preview || "Untitled check"}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      #{item.id} · {item.modality === "video" ? "Video" : "Text"} ·{" "}
                      {item.verdict === "UNVERIFIED"
                        ? "Confidence hidden"
                        : `Confidence: ${formatPercent(item.confidence, 1)}`}
                    </p>
                  </div>
                </div>
                <VerdictBadge verdict={item.verdict} compact />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}