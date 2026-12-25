import { useMemo, useState } from "react";
import {
  Search,
  Eye,
  Trash2,
  X,
  FileText,
  Video,
  Inbox,
  AlertCircle,
  Loader2,
} from "lucide-react";
import VerdictBadge from "../components/VerdictBadge";
import VerdictBanner from "../components/VerdictBanner";
import { deleteCheck, getCheckById } from "../api/client";
import {
  formatNumber,
  formatPercent,
  getTextVerdictSentence,
  getVideoVerdictSentence,
} from "../utils/verdict";

const FILTER_TABS = [
  { id: "ALL", label: "All" },
  { id: "REAL", label: "Likely real" },
  { id: "FAKE", label: "Likely fake" },
  { id: "SCENE_SUSPECTED_AI", label: "Scene AI" },
  { id: "UNVERIFIED", label: "Couldn't verify" },
];

function formatShortDate(iso) {
  if (!iso) return "Not available";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not available";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export default function HistoryView({ history = [], onRefresh }) {
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [actionError, setActionError] = useState("");

  const [viewingItem, setViewingItem] = useState(null);
  const [viewLoading, setViewLoading] = useState(false);

  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const counts = useMemo(() => {
    const out = { ALL: history.length, REAL: 0, FAKE: 0, SCENE_SUSPECTED_AI: 0, UNVERIFIED: 0 };
    for (const item of history) {
      if (out[item.verdict] !== undefined) out[item.verdict] += 1;
      else out.UNVERIFIED += 1;
    }
    return out;
  }, [history]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return history.filter((item) => {
      if (filter !== "ALL" && item.verdict !== filter) return false;
      if (!q) return true;
      const preview = String(item.input_preview || "").toLowerCase();
      const model = String(item.model_used || "").toLowerCase();
      return preview.includes(q) || model.includes(q) || String(item.id).includes(q);
    });
  }, [history, filter, search]);

  const handleView = async (item) => {
    setActionError("");
    setViewLoading(true);
    setViewingItem(item);
    try {
      const full = await getCheckById(item.id);
      setViewingItem(full);
    } catch {
      let parsed = {};
      try {
        parsed = JSON.parse(item.details_json || "{}");
      } catch {
        parsed = {};
      }
      setViewingItem({ ...item, details: parsed });
    } finally {
      setViewLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setActionError("");
    try {
      await deleteCheck(pendingDelete.id);
      setPendingDelete(null);
      if (viewingItem?.id === pendingDelete.id) setViewingItem(null);
      await onRefresh?.();
    } catch (err) {
      setActionError(err?.message || "Failed to delete record.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Tinted Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#c6d6e8] bg-[#eef4fb] p-4 dark:border-[#223352] dark:bg-[#0f1a2e] lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Filter history by verdict" className="flex flex-wrap gap-2">
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  active
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-[#c6d6e8] bg-white text-slate-700 hover:bg-slate-50 dark:border-[#223352] dark:bg-[#132038] dark:text-slate-300"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? "bg-white/20 text-white" : "bg-[#eef4fb] text-slate-600 dark:bg-[#0f1a2e] dark:text-slate-300"
                  }`}
                >
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search text, file, or ID..."
            aria-label="Search verification history"
            className="w-full rounded-xl border border-[#c6d6e8] bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:outline-none dark:border-[#223352] dark:bg-[#132038] dark:text-slate-100"
          />
        </div>
      </div>

      {/* Main Table Card */}
      <section className="overflow-hidden rounded-2xl border border-[#c6d6e8] bg-white shadow-2xs dark:border-[#223352] dark:bg-[#132038]">
        {history.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <Inbox className="h-8 w-8 text-slate-400" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              No verification history yet
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Completed text and video checks will be saved here automatically.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-600 dark:text-slate-400">
            No records match your current filter or search.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#c6d6e8] bg-[#e8f0f9] text-xs font-bold text-slate-600 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Result</th>
                  <th className="px-4 py-3">Confidence</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2ecf7] dark:divide-[#1e2d45]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#f4f8fd] dark:hover:bg-[#182744]">
                    <td className="max-w-xs px-4 py-3.5 sm:max-w-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eef4fb] text-slate-600 dark:bg-[#0f1a2e] dark:text-slate-300">
                          {item.modality === "video" ? <Video className="h-3.5 w-3.5" /> : <FileText className="h-3.5 w-3.5" />}
                        </span>
                        <div className="min-w-0">
                          <p dir="auto" className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {item.input_preview || "Untitled check"}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            #{item.id} ·{" "}
                            {item.modality === "video" ? "Video" : item.language === "ur" ? "Urdu text" : "English text"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <VerdictBadge verdict={item.verdict} compact />
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-800 tabular-nums dark:text-slate-200">
                      {item.verdict === "UNVERIFIED" ? "—" : formatPercent(item.confidence, 1)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap dark:text-slate-400">
                      {formatShortDate(item.created_at)}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleView(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#c6d6e8] bg-[#eef4fb] px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-200 dark:hover:text-sky-300"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(item)}
                          aria-label={`Delete check #${item.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* View Detail Modal */}
      {viewingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="view-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#c6d6e8] bg-white p-6 shadow-xl dark:border-[#223352] dark:bg-[#132038]">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 id="view-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Check #{viewingItem.id} Details
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Saved on {formatShortDate(viewingItem.created_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingItem(null)}
                aria-label="Close details modal"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#1d2e4d]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {viewLoading ? (
              <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-600 dark:text-slate-300">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading details...
              </div>
            ) : (
              <div className="space-y-4">
                <VerdictBanner
                  verdict={viewingItem.verdict}
                  confidence={viewingItem.confidence}
                  explanation={
                    viewingItem.modality === "video"
                      ? getVideoVerdictSentence({ verdict: viewingItem.verdict, ...(viewingItem.details || {}) })
                      : getTextVerdictSentence({ verdict: viewingItem.verdict, ...(viewingItem.details || {}) })
                  }
                  contextLabel={viewingItem.modality === "video" ? "Saved video check" : "Saved text check"}
                />

                <div className="rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-4 dark:border-[#223352] dark:bg-[#0f1a2e]">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Input preview</p>
                  <p dir="auto" className="mt-1 text-sm leading-relaxed text-slate-900 dark:text-slate-100">
                    {viewingItem.input_preview || "Not available"}
                  </p>
                </div>

                <dl className="grid gap-3 rounded-xl border border-[#c6d6e8] p-4 text-xs dark:border-[#223352] sm:grid-cols-2">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Modality</dt>
                    <dd className="mt-0.5 font-semibold capitalize text-slate-900 dark:text-slate-100">
                      {viewingItem.modality || "Not available"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Model</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                      {viewingItem.model_used || "Not available"}
                    </dd>
                  </div>

                  {viewingItem.modality === "video" ? (
                    <>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Face check score</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatPercent(viewingItem.details?.face_fake_probability, 1)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Full-frame score</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatPercent(viewingItem.details?.aigc_fake_probability, 1)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Mean blur score</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {formatNumber(viewingItem.details?.mean_blur_score, 2)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Faces detected</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          {viewingItem.details?.faces_detected ?? "Not available"} /{" "}
                          {viewingItem.details?.frames_analyzed ?? "Not available"}
                        </dd>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Language</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
                          {viewingItem.language === "ur" ? "Urdu (UR)" : "English (EN)"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate-500 dark:text-slate-400">Style probabilities</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                          REAL: {formatPercent(viewingItem.details?.probabilities?.REAL, 1)} · FAKE:{" "}
                          {formatPercent(viewingItem.details?.probabilities?.FAKE, 1)}
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {pendingDelete && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          aria-describedby="delete-modal-desc"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#c6d6e8] bg-white p-6 shadow-xl dark:border-[#223352] dark:bg-[#132038]">
            <h3 id="delete-modal-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
              Delete verification record #{pendingDelete.id}?
            </h3>
            <p id="delete-modal-desc" className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This permanently removes the record from your history and updates all Dashboard and Analytics totals.
            </p>
            <p
              dir="auto"
              className="mt-3 truncate rounded-xl border border-[#c6d6e8] bg-[#eef4fb] px-3 py-2 text-xs text-slate-700 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-200"
            >
              {pendingDelete.input_preview}
            </p>

            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setPendingDelete(null)}
                className="rounded-xl border border-[#c6d6e8] bg-[#eef4fb] px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-[#e1ecf8] dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {deleting ? "Deleting..." : "Delete record"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}