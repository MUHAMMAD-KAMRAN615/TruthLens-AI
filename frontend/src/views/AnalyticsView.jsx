import { useEffect, useState } from "react";
import { BarChart2, ChevronDown, PieChart as PieIcon } from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { getAnalytics } from "../api/client";

const RANGES = [7, 14, 30];

const OFFLINE_BENCHMARKS = [
  { name: "English Text", model: "DistilRoBERTa-base", score: "99.97% Acc · 0.9997 F1 (ISOT)" },
  { name: "Urdu Text", model: "XLM-RoBERTa-base", score: "91.87% Acc · 0.9158 F1 (Ax-to-Grind)" },
  { name: "Video Face Check", model: "EfficientNet-B0 + MTCNN", score: "95.00% Video Acc · 0.9856 ROC-AUC (FF++ c23)" },
  { name: "Video Full-Frame Check", model: "CLIP ViT-B/32", score: "0.9198 Val Video AUC (DF26)" },
];

export default function AnalyticsView({ analytics: initialAnalytics, isDark = false }) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState(initialAnalytics);
  const [loadingRange, setLoadingRange] = useState(false);

  useEffect(() => {
    if (days === 7 && initialAnalytics) setData(initialAnalytics);
  }, [days, initialAnalytics]);

  useEffect(() => {
    let active = true;
    const loadRange = async () => {
      setLoadingRange(true);
      try {
        const fresh = await getAnalytics(days);
        if (active && fresh) setData(fresh);
      } catch {
      } finally {
        if (active) setLoadingRange(false);
      }
    };
    loadRange();
    return () => {
      active = false;
    };
  }, [days]);

  const byVerdict = data?.by_verdict || {};
  const byLanguage = data?.by_language || {};
  const dailyChecks = Array.isArray(data?.daily_checks) ? data.daily_checks : [];

  const realCount = Number(byVerdict.REAL || 0);
  const fakeCount = Number(byVerdict.FAKE || 0);
  const sceneAiCount = Number(byVerdict.SCENE_SUSPECTED_AI || 0);
  const unverifiedCount = Number(byVerdict.UNVERIFIED || 0);
  const total = realCount + fakeCount + sceneAiCount + unverifiedCount;

  const enCount = Number(byLanguage.en || 0);
  const urCount = Number(byLanguage.ur || 0);
  const videoCount = Number(byLanguage.video || 0);
  const langTotal = enCount + urCount + videoCount;

  const rangeTotal = dailyChecks.reduce((s, d) => s + Number(d.count || 0), 0);
  const axisColor = isDark ? "#94a3b8" : "#475569";
  const gridColor = isDark ? "#1e2d45" : "#d7e3f1";

  const pct = (part, whole) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : "0.0%");
  const widthPct = (part, whole) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "0%");

  const verdictRows = [
    { label: "Likely real", count: realCount, bar: "bg-emerald-600" },
    { label: "Likely fake", count: fakeCount, bar: "bg-red-600" },
    { label: "Scene suspected AI", count: sceneAiCount, bar: "bg-violet-600" },
    { label: "Couldn't verify", count: unverifiedCount, bar: "bg-amber-500" },
  ];

  const languageRows = [
    { label: "English text (EN)", count: enCount, bar: "bg-blue-600" },
    { label: "Urdu text (UR)", count: urCount, bar: "bg-indigo-600" },
    { label: "Video uploads (.mp4)", count: videoCount, bar: "bg-slate-600 dark:bg-slate-400" },
  ];

  return (
    <div className="space-y-6">
      {/* Daily Checks Chart */}
      <section className="rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Daily checks
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {rangeTotal} check{rangeTotal === 1 ? "" : "s"} in the last {days} days
              {loadingRange ? " · Updating..." : ""}
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-1 text-xs dark:border-[#223352] dark:bg-[#0f1a2e]">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setDays(r)}
                className={`rounded-lg px-3 py-1 font-semibold transition ${
                  days === r
                    ? "bg-blue-600 text-white"
                    : "text-slate-700 hover:text-slate-900 dark:text-slate-300"
                }`}
              >
                {r}d
              </button>
            ))}
          </div>
        </div>

        {rangeTotal === 0 ? (
          <div className="flex h-60 flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d6e8] bg-[#eef4fb] px-4 text-center dark:border-[#223352] dark:bg-[#0f1a2e]">
            <BarChart2 className="h-7 w-7 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              No checks recorded in the last {days} days
            </p>
          </div>
        ) : (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyChecks} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                <XAxis
                  dataKey={days <= 7 ? "label" : "date"}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: axisColor }}
                  tickFormatter={(val) => (days > 7 ? String(val).slice(5) : val)}
                />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: axisColor }} />
                <Tooltip
                  cursor={{ fill: isDark ? "#192844" : "#e8f0f9" }}
                  formatter={(v) => [`${v}`, "Checks"]}
                  labelFormatter={(_, payload) => payload?.[0]?.payload?.date || ""}
                  contentStyle={{
                    borderRadius: "10px",
                    backgroundColor: isDark ? "#0d182b" : "#ffffff",
                    borderColor: isDark ? "#223352" : "#cbd5e1",
                    color: isDark ? "#f1f5f9" : "#0f172a",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Verdict & Language Breakdowns */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Verdict breakdown
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              All categories sum to {total} total check{total === 1 ? "" : "s"}
            </p>
          </div>

          {total === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d6e8] bg-[#eef4fb] py-10 text-center dark:border-[#223352] dark:bg-[#0f1a2e]">
              <PieIcon className="h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">No verdict data yet</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#e2ecf7] dark:bg-[#0f1a2e]">
                {verdictRows.map((row) => (
                  <div key={row.label} className={row.bar} style={{ width: widthPct(row.count, total) }} />
                ))}
              </div>
              <ul className="space-y-3">
                {verdictRows.map((row) => (
                  <li key={row.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{row.label}</span>
                      <span className="font-semibold text-slate-600 tabular-nums dark:text-slate-400">
                        {row.count} ({pct(row.count, total)})
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2ecf7] dark:bg-[#0f1a2e]">
                      <div className={`h-full rounded-full ${row.bar}`} style={{ width: widthPct(row.count, total) }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6">
          <div className="mb-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Language &amp; media split
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              All inputs sum to {langTotal} total check{langTotal === 1 ? "" : "s"}
            </p>
          </div>

          {langTotal === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d6e8] bg-[#eef4fb] py-10 text-center dark:border-[#223352] dark:bg-[#0f1a2e]">
              <PieIcon className="h-7 w-7 text-slate-400" />
              <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">No language data yet</p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#e2ecf7] dark:bg-[#0f1a2e]">
                {languageRows.map((row) => (
                  <div key={row.label} className={row.bar} style={{ width: widthPct(row.count, langTotal) }} />
                ))}
              </div>
              <ul className="space-y-3">
                {languageRows.map((row) => (
                  <li key={row.label} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{row.label}</span>
                      <span className="font-semibold text-slate-600 tabular-nums dark:text-slate-400">
                        {row.count} ({pct(row.count, langTotal)})
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#e2ecf7] dark:bg-[#0f1a2e]">
                      <div className={`h-full rounded-full ${row.bar}`} style={{ width: widthPct(row.count, langTotal) }} />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Collapsible Offline Benchmarks (Tinted Shell) */}
      <details className="group rounded-2xl border border-[#c6d6e8] bg-[#eef4fb] p-5 dark:border-[#223352] dark:bg-[#0f1a2e]">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-slate-900 dark:text-slate-100">
          Offline model validation benchmarks
          <ChevronDown className="h-4 w-4 text-slate-500 transition group-open:rotate-180" />
        </summary>
        <div className="mt-4 grid gap-3 border-t border-[#c6d6e8] pt-4 dark:border-[#223352] sm:grid-cols-2">
          {OFFLINE_BENCHMARKS.map((item) => (
            <div key={item.name} className="rounded-xl border border-[#c6d6e8] bg-white p-3.5 dark:border-[#223352] dark:bg-[#132038]">
              <p className="text-xs font-bold text-blue-700 dark:text-sky-400">{item.name}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">{item.model}</p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{item.score}</p>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}