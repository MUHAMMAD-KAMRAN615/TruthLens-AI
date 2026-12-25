import { useMemo, useState } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Info,
  ExternalLink,
  SearchX,
  ShieldAlert,
} from "lucide-react";
import {
  getSafeUrl,
  getVerdictSourceConflict,
  normalizeStance,
  summarizeSources,
} from "../utils/sources";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "supports", label: "Supports" },
  { id: "contradicts", label: "Contradicts" },
  { id: "other", label: "Other" },
];

const STANCE_STYLES = {
  supports: {
    label: "Supports",
    badge:
      "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300",
    Icon: CheckCircle2,
  },
  contradicts: {
    label: "Contradicts",
    badge:
      "border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300",
    Icon: AlertTriangle,
  },
  other: {
    label: "Other",
    badge:
      "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
    Icon: Info,
  },
};

const SUMMARY_STYLES = {
  supports:
    "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-200",
  contradicts:
    "border-red-300 bg-red-50 text-red-900 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-200",
  mixed:
    "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200",
  other:
    "border-[#c6d6e8] bg-[#eef4fb] text-slate-800 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-200",
  empty:
    "border-[#c6d6e8] bg-[#eef4fb] text-slate-700 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300",
};

export default function SourcesPanel({ sources = [], modelVerdict }) {
  const [filter, setFilter] = useState("all");
  const list = Array.isArray(sources) ? sources : [];
  const summary = useMemo(() => summarizeSources(list), [list]);
  const conflictNotice = useMemo(
    () => getVerdictSourceConflict(modelVerdict, summary),
    [modelVerdict, summary]
  );

  const counts = useMemo(() => {
    const c = { all: list.length, supports: 0, contradicts: 0, other: 0 };
    for (const s of list) c[normalizeStance(s.stance)] += 1;
    return c;
  }, [list]);

  const visibleSources = useMemo(() => {
    if (filter === "all") return list;
    return list.filter((s) => normalizeStance(s.stance) === filter);
  }, [list, filter]);

  return (
    <section
      aria-labelledby="sources-heading"
      className="space-y-4 rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6"
    >
      <div>
        <h3 id="sources-heading" className="text-base font-bold text-slate-900 dark:text-slate-100">
          Source check
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Shown separately from the writing-pattern verdict. Publishers are counted once in the summary.
        </p>
      </div>

      {/* Summary Banner */}
      <div className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold ${SUMMARY_STYLES[summary.tone]}`}>
        {summary.tone === "empty" ? (
          <SearchX className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : summary.tone === "supports" ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : summary.tone === "contradicts" || summary.tone === "mixed" ? (
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{summary.text}</span>
      </div>

      {/* Model vs Source Conflict Notice */}
      {conflictNotice && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <p>{conflictNotice}</p>
        </div>
      )}

      {/* Filter Chips & Cards */}
      {list.length > 0 && (
        <>
          <div role="tablist" aria-label="Filter sources by stance" className="flex flex-wrap gap-2">
            {FILTERS.map((f) => {
              const active = filter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(f.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-[#c6d6e8] bg-[#eef4fb] text-slate-700 hover:bg-[#e1ecf8] dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300 dark:hover:bg-[#192844]"
                  }`}
                >
                  <span>{f.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-white text-slate-600 dark:bg-[#132038] dark:text-slate-300"
                    }`}
                  >
                    {counts[f.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {visibleSources.length === 0 ? (
            <p className="rounded-xl border border-[#c6d6e8] bg-[#eef4fb] py-6 text-center text-xs text-slate-600 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-400">
              No sources in this category.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {visibleSources.map((src, idx) => {
                const bucket = normalizeStance(src.stance);
                const ui = STANCE_STYLES[bucket];
                const StanceIcon = ui.Icon;
                const safeHref = getSafeUrl(src.url);

                return (
                  <li
                    key={`${src.url || src.title}-${idx}`}
                    className="rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-4 dark:border-[#223352] dark:bg-[#0f1a2e]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        {src.publisher || "Unknown publisher"}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${ui.badge}`}
                      >
                        <StanceIcon className="h-3 w-3" aria-hidden="true" />
                        {ui.label}
                      </span>
                    </div>
                    <p dir="auto" className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {src.title || "Untitled article"}
                    </p>
                    {src.snippet && (
                      <p dir="auto" className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {src.snippet}
                      </p>
                    )}
                    {safeHref && (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline dark:text-sky-400"
                      >
                        Read article
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
}