import { ChevronDown, Info } from "lucide-react";
import VerdictBanner from "./VerdictBanner";
import SourcesPanel from "./SourcesPanel";
import { formatPercent, getTextVerdictSentence } from "../utils/verdict";

function getSentenceStyle(direction) {
  if (direction === "FAKE") {
    return {
      card: "border-red-300 bg-red-50/75 dark:border-red-500/40 dark:bg-red-950/35",
      label: "Pushes toward likely fake",
      badge: "text-red-700 dark:text-red-300",
    };
  }
  if (direction === "REAL") {
    return {
      card: "border-emerald-300 bg-emerald-50/75 dark:border-emerald-500/40 dark:bg-emerald-950/35",
      label: "Pushes toward likely real",
      badge: "text-emerald-700 dark:text-emerald-300",
    };
  }
  return {
    card: "border-[#c6d6e8] bg-[#eef4fb] dark:border-[#223352] dark:bg-[#0f1a2e]",
    label: "Minimal effect",
    badge: "text-slate-600 dark:text-slate-400",
  };
}

export default function TextResult({ result }) {
  if (!result) return null;

  const sentences = Array.isArray(result.sentence_explanations)
    ? result.sentence_explanations
    : [];

  return (
    <div className="space-y-5">
      <VerdictBanner
        verdict={result.verdict}
        confidence={result.confidence}
        explanation={getTextVerdictSentence(result)}
        contextLabel="Text analysis result (writing patterns only)"
      />

      <SourcesPanel sources={result.sources} modelVerdict={result.verdict} />

      {sentences.length > 0 && (
        <section
          aria-labelledby="sentence-sensitivity-heading"
          className="space-y-3 rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6"
        >
          <div>
            <h3 id="sentence-sensitivity-heading" className="text-base font-bold text-slate-900 dark:text-slate-100">
              Sentence sensitivity
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Shows how removing each sentence changed the model&apos;s fake-style score.
            </p>
          </div>

          <ul className="space-y-2.5">
            {sentences.map((item) => {
              const ui = getSentenceStyle(item.direction);
              const hasImpact =
                item.impact !== null &&
                item.impact !== undefined &&
                !Number.isNaN(Number(item.impact));
              const impactText = hasImpact
                ? `${Number(item.impact) >= 0 ? "+" : ""}${(Number(item.impact) * 100).toFixed(1)}%`
                : "Not available";

              return (
                <li key={item.index} className={`rounded-xl border p-3.5 ${ui.card}`}>
                  <p dir="auto" className="text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                    {item.sentence}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={`font-semibold ${ui.badge}`}>{ui.label}</span>
                    <span className="text-slate-600 tabular-nums dark:text-slate-400">
                      Score change when removed:{" "}
                      <strong className="text-slate-900 dark:text-slate-100">{impactText}</strong>
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          {result.explanation_note && (
            <div className="flex items-start gap-2 rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-3 text-xs text-slate-600 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
              <p>{result.explanation_note}</p>
            </div>
          )}
        </section>
      )}

      <details className="group rounded-2xl border border-[#c6d6e8] bg-[#eef4fb] p-5 text-xs text-slate-600 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-400">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-md text-sm font-bold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-100">
          Technical details
          <ChevronDown className="h-4 w-4 text-slate-500 transition group-open:rotate-180" aria-hidden="true" />
        </summary>
        <dl className="mt-4 grid gap-3 border-t border-[#c6d6e8] pt-4 dark:border-[#223352] sm:grid-cols-2">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Model</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
              {result.model_used || "Not available"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Detected language</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
              {result.language === "ur" ? "Urdu (UR)" : result.language === "en" ? "English (EN)" : "Not available"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Style score (REAL)</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {formatPercent(result.probabilities?.REAL, 1)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Style score (FAKE)</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {formatPercent(result.probabilities?.FAKE, 1)}
            </dd>
          </div>
        </dl>
      </details>
    </div>
  );
}