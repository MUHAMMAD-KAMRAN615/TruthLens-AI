import { useState } from "react";
import { Flag, Star, CheckCircle2, Loader2 } from "lucide-react";
import { submitFeedback, submitReport } from "../api/client";

export default function ReportFeedbackBox({ checkId }) {
  const [rating, setRating] = useState(0);
  const [feedbackSent, setFeedbackSent] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [reportType, setReportType] = useState("false_positive");
  const [description, setDescription] = useState("");
  const [reportSent, setReportSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!checkId) return null;

  const handleRate = async (stars) => {
    setRating(stars);
    setError("");
    try {
      await submitFeedback({ check_id: checkId, rating: stars });
      setFeedbackSent(true);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleReport = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await submitReport({ check_id: checkId, report_type: reportType, description });
      setReportSent(true);
      setShowReport(false);
      setDescription("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#1e2d45] dark:bg-[#132038]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
            Rate this result:
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleRate(n)}
                aria-label={`Rate ${n} star${n > 1 ? "s" : ""}`}
                className="p-0.5 transition hover:scale-110"
              >
                <Star
                  className={`h-4 w-4 ${
                    n <= rating
                      ? "fill-amber-400 text-amber-400"
                      : "text-slate-300 dark:text-slate-600"
                  }`}
                />
              </button>
            ))}
          </div>
          {feedbackSent && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> Thanks!
            </span>
          )}
        </div>

        {reportSent ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" /> Report submitted to Admin
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setShowReport((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-300"
          >
            <Flag className="h-3.5 w-3.5" /> Report Wrong Result
          </button>
        )}
      </div>

      {error && (
        <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      )}

      {showReport && (
        <form onSubmit={handleReport} className="mt-4 space-y-3 border-t border-slate-200 pt-3 dark:border-[#1e2d45]">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Issue Type
              </label>
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-[#2a3f63] dark:bg-[#0d182b] dark:text-slate-100"
              >
                <option value="false_positive">False Positive (Real marked as Fake)</option>
                <option value="false_negative">False Negative (Fake marked as Real)</option>
                <option value="offensive">Offensive / Inappropriate</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                Notes (optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Briefly explain why the verdict seems wrong..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 dark:border-[#2a3f63] dark:bg-[#0d182b] dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowReport(false)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:border-[#223352] dark:text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Submit Report
            </button>
          </div>
        </form>
      )}
    </div>
  );
}