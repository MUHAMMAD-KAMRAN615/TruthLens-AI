import { useCallback, useEffect, useRef, useState } from "react";
import {
  FileText,
  Video,
  Upload,
  Loader2,
  X,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { analyzeText, analyzeVideo } from "../api/client";
import TextResult from "../components/TextResult";
import VideoResult from "../components/VideoResult";
import ReportFeedbackBox from "../components/ReportFeedbackBox";

const QUICK_SAMPLES = [
  {
    label: "News",
    text: "The central bank kept interest rates unchanged on Wednesday amid moderating inflation and a steady labor market.",
  },
  {
    label: "Health",
    text: "SHOCKING secret cure: drinking boiled baking soda every morning cures diabetes in 3 days while doctors hide the truth!",
  },
  {
    label: "Education",
    text: "The university announced revised semester exam dates on its official portal following weather advisories.",
  },
  {
    label: "Urdu",
    text: "اسٹیٹ بینک آف پاکستان نے نئی مانیٹری پالیسی کا اعلان کر دیا ہے جس کے تحت شرح سود برقرار رکھی گئی ہے۔",
  },
];

export default function AnalyzerView({
  initialMode = "text",
  initialText = "",
  autoRun = false,
  isOnline,
  isDark = false,
  onCheckComplete,
}) {
  const [mode, setMode] = useState(initialMode);
  const [textInput, setTextInput] = useState(initialText);
  const [videoFile, setVideoFile] = useState(null);

  const [loading, setLoading] = useState(false);
  const [uploadState, setUploadState] = useState(null);
  const [error, setError] = useState("");

  const [textResult, setTextResult] = useState(null);
  const [videoResult, setVideoResult] = useState(null);

  const abortRef = useRef(null);
  const hasAutoRunRef = useRef(false);

  const runTextCheck = useCallback(
    async (value) => {
      const cleaned = value.trim();
      if (!cleaned) return;
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError("");
      setTextResult(null);
      try {
        const res = await analyzeText(cleaned, { signal: controller.signal });
        setTextResult(res);
        onCheckComplete?.();
      } catch (err) {
        if (err?.name !== "AbortError") {
          setError(err?.message || "Text analysis failed.");
        }
      } finally {
        abortRef.current = null;
        setLoading(false);
      }
    },
    [onCheckComplete]
  );

  useEffect(() => {
    if (autoRun && initialText && isOnline && !hasAutoRunRef.current) {
      hasAutoRunRef.current = true;
      runTextCheck(initialText);
    }
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [autoRun, initialText, isOnline, runTextCheck]);

  const handleCancel = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setLoading(false);
    setUploadState(null);
    setError("Analysis cancelled.");
  };

  const handleAnalyzeVideo = async (e) => {
    e.preventDefault();
    if (!videoFile) return;

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError("");
    setVideoResult(null);
    setUploadState({ phase: "uploading", percent: null });

    try {
      const res = await analyzeVideo(videoFile, {
        signal: controller.signal,
        onProgress: (info) => setUploadState(info),
      });
      setVideoResult(res);
      onCheckComplete?.();
    } catch (err) {
      if (err?.name !== "AbortError") {
        setError(err?.message || "Video analysis failed.");
      }
    } finally {
      abortRef.current = null;
      setUploadState(null);
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Segmented Mode Bar (Tinted shell) */}
      <div
        role="tablist"
        aria-label="Analysis type"
        className="inline-flex rounded-2xl border border-[#c6d6e8] bg-[#e8f0f9] p-1 dark:border-[#223352] dark:bg-[#0f1a2e]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "text"}
          disabled={loading}
          onClick={() => {
            setMode("text");
            setError("");
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            mode === "text"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-700 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-[#192844]"
          } disabled:opacity-60`}
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          Text (EN / UR)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "video"}
          disabled={loading}
          onClick={() => {
            setMode("video");
            setError("");
          }}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
            mode === "video"
              ? "bg-blue-600 text-white shadow-xs"
              : "text-slate-700 hover:bg-white/60 dark:text-slate-300 dark:hover:bg-[#192844]"
          } disabled:opacity-60`}
        >
          <Video className="h-4 w-4" aria-hidden="true" />
          Video (.mp4)
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {mode === "text" ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runTextCheck(textInput);
          }}
          className="space-y-4 rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6"
        >
          <div>
            <label htmlFor="analyzer-text-input" className="block text-sm font-bold text-slate-900 dark:text-slate-100">
              Paste an English or Urdu headline or article
            </label>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Evaluates writing style and searches recent news sources separately.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <Sparkles className="h-3 w-3 text-blue-600 dark:text-sky-400" aria-hidden="true" />
              Examples:
            </span>
            {QUICK_SAMPLES.map((s) => (
              <button
                key={s.label}
                type="button"
                disabled={loading}
                onClick={() => {
                  setTextInput(s.text);
                  setError("");
                }}
                className="rounded-full border border-[#c6d6e8] bg-[#eef4fb] px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300 dark:hover:text-sky-300"
              >
                {s.label}
              </button>
            ))}
          </div>

          <textarea
            id="analyzer-text-input"
            dir="auto"
            rows={5}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            disabled={loading}
            placeholder="Enter text in English or اردو..."
            className="w-full rounded-xl border border-[#c6d6e8] bg-[#f8fbff] p-3.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus-visible:border-blue-600 focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 disabled:opacity-60 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-100 dark:focus-visible:bg-[#0d182b]"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading || !textInput.trim() || !isOnline}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loading ? "Checking text..." : "Analyze text"}
            </button>

            {textInput && !loading && (
              <button
                type="button"
                onClick={() => {
                  setTextInput("");
                  setTextResult(null);
                  setError("");
                }}
                className="rounded-xl border border-[#c6d6e8] bg-[#eef4fb] px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-[#e1ecf8] dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300"
              >
                Clear
              </button>
            )}

            {loading && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c6d6e8] bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Cancel
              </button>
            )}
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleAnalyzeVideo}
          className="space-y-4 rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6"
        >
          <label
            htmlFor="analyzer-video-input"
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
              loading
                ? "cursor-not-allowed border-[#c6d6e8] bg-[#eef4fb] dark:border-[#223352] dark:bg-[#0f1a2e]"
                : "border-[#b5cae2] bg-[#eef4fb] hover:border-blue-500 dark:border-[#223352] dark:bg-[#0f1a2e] dark:hover:border-sky-400"
            }`}
          >
            <Upload className="mb-2 h-7 w-7 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {videoFile ? videoFile.name : "Choose an .mp4 video file (max 50 MB)"}
            </span>
            <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Samples 15 frames for face check (EfficientNet-B0) and full-frame check (CLIP ViT-B/32)
            </span>
            <input
              id="analyzer-video-input"
              type="file"
              accept="video/mp4,video/*"
              disabled={loading}
              onChange={(e) => {
                setVideoFile(e.target.files?.[0] || null);
                setError("");
              }}
              className="sr-only"
            />
          </label>

          {loading && uploadState && (
            <div
              aria-live="polite"
              className="space-y-2 rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-4 dark:border-[#223352] dark:bg-[#0f1a2e]"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>
                  {uploadState.phase === "analyzing"
                    ? "Upload complete. Running models on video frames..."
                    : "Uploading video to backend..."}
                </span>
                {uploadState.phase === "uploading" && uploadState.percent !== null && (
                  <span className="tabular-nums">{uploadState.percent}%</span>
                )}
              </div>

              {uploadState.phase === "uploading" && uploadState.percent !== null && (
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${uploadState.percent}%` }} />
                </div>
              )}

              {uploadState.phase === "analyzing" && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Server inference time depends on video length and CPU speed.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading || !videoFile || !isOnline}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {loading ? "Processing video..." : "Analyze video"}
            </button>

            {loading && (
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c6d6e8] bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      {mode === "text" && textResult && (
        <>
          <TextResult result={textResult} />
          <ReportFeedbackBox key={textResult.id} checkId={textResult.id} />
        </>
      )}
      {mode === "video" && videoResult && (
        <>
          <VideoResult result={videoResult} isDark={isDark} />
          <ReportFeedbackBox key={videoResult.id} checkId={videoResult.id} />
        </>
      )}
    </div>
  );
}