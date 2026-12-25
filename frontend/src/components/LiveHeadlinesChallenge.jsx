import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Radio,
  Shuffle,
  Pause,
  Play,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  WifiOff,
  Loader2,
} from "lucide-react";
import { getLiveHeadlines } from "../api/client";

const TOPICS = ["All", "Crypto", "Finance", "AI & Tech", "Health", "News", "Urdu News"];

export default function LiveHeadlinesChallenge({ onVerifyHeadline }) {
  const [items, setItems] = useState([]);
  const [topic, setTopic] = useState("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [paused, setPaused] = useState(false);
  const [guesses, setGuesses] = useState({});

  const loadHeadlines = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError("");
    try {
      const data = await getLiveHeadlines(36, forceRefresh);
      setItems(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      setItems([]);
      setError(err?.message || "Could not load live headlines.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHeadlines(false);
  }, [loadHeadlines]);

  const topicCounts = useMemo(() => {
    const counts = { All: items.length };
    for (const item of items) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [items]);

  const filtered = useMemo(() => {
    if (topic === "All") return items;
    return items.filter((item) => item.category === topic);
  }, [items, topic]);

  const handleGuess = (key, choice) => {
    setGuesses((prev) => ({ ...prev, [key]: choice }));
  };

  const shouldScroll = filtered.length >= 3;
  const trackItems = shouldScroll ? [...filtered, ...filtered] : filtered;

  return (
    <section
      aria-labelledby="live-headlines-heading"
      className="flex h-full flex-col rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:border-sky-500/30 dark:bg-sky-500/15 dark:text-sky-300">
            <Radio className="h-3 w-3 animate-pulse" aria-hidden="true" />
            Live Wire · Spot &amp; Verify
          </span>
          <h3 id="live-headlines-heading" className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100">
            Live News Verification Feed
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Hover to pause, make a quick call, or verify any headline with AI.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          {shouldScroll && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Resume scrolling headlines" : "Pause scrolling headlines"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#c6d6e8] bg-[#eef4fb] text-slate-700 transition hover:bg-[#e1ecf8] dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => loadHeadlines(true)}
            title="Shuffle & refresh live headlines"
            className="inline-flex items-center gap-1 rounded-lg border border-[#c6d6e8] bg-[#eef4fb] px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#e1ecf8] disabled:opacity-50 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300"
          >
            <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
            Shuffle
          </button>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {TOPICS.map((t) => {
          const active = topic === t;
          const count = topicCounts[t] || 0;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTopic(t)}
              className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                active
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-[#c6d6e8] bg-[#eef4fb] text-slate-700 hover:bg-[#e1ecf8] dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300"
              }`}
            >
              {t}
              {!loading && count > 0 ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>

      {/* Scrolling Viewport */}
      <div className="mt-3.5 flex-1">
        {loading ? (
          <div className="flex h-64 items-center justify-center gap-2 rounded-xl border border-[#c6d6e8] bg-[#eef4fb] text-xs font-semibold text-slate-600 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
            Fetching live headlines...
          </div>
        ) : error || filtered.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-[#c6d6e8] bg-[#eef4fb] px-4 text-center dark:border-[#223352] dark:bg-[#0f1a2e]">
            <WifiOff className="h-6 w-6 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              {error || "No live headlines available in this category."}
            </p>
            <button
              type="button"
              onClick={() => loadHeadlines(true)}
              className="mt-3 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="tl-marquee-viewport relative h-64 overflow-hidden rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-2.5 dark:border-[#223352] dark:bg-[#0f1a2e]">
            <div
              className={`space-y-2.5 ${
                shouldScroll ? "tl-marquee-track" : ""
              } ${paused ? "tl-marquee-paused" : ""}`}
            >
              {trackItems.map((item, idx) => {
                const stableKey = item.url || item.title;
                const userGuess = guesses[stableKey];

                return (
                  <article
                    key={`${stableKey}-${idx}`}
                    className="rounded-xl border border-[#c6d6e8] bg-white p-3 transition hover:border-blue-400 dark:border-[#223352] dark:bg-[#132038] dark:hover:border-sky-500/60"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold text-blue-700 dark:text-sky-400">
                        {item.category}
                      </span>
                      <span className="truncate font-medium text-slate-500 dark:text-slate-400">
                        {item.publisher}
                      </span>
                    </div>

                    <p
                      dir="auto"
                      className="mt-1 line-clamp-2 text-xs font-semibold leading-relaxed text-slate-900 dark:text-slate-100"
                    >
                      {item.title}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-[#1e2d45]">
                      {!userGuess ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleGuess(stableKey, "REAL")}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Looks real
                          </button>
                          <button
                            type="button"
                            onClick={() => handleGuess(stableKey, "SUSPICIOUS")}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                          >
                            <AlertTriangle className="h-3 w-3" />
                            Suspicious
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          Your call:{" "}
                          <strong className="text-blue-700 dark:text-sky-400">
                            {userGuess === "REAL" ? "Real" : "Suspicious"}
                          </strong>
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => onVerifyHeadline?.(item.title)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        Verify
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}