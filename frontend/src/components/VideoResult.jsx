import { useEffect, useState } from "react";
import { ScanFace, Image as ImageIcon, AlertTriangle, ChevronDown } from "lucide-react";
import VerdictBanner from "./VerdictBanner";
import VerdictBadge from "./VerdictBadge";
import HeatmapViewer from "./HeatmapViewer";
import FrameTimeline from "./FrameTimeline";
import { formatNumber, formatPercent, getVideoVerdictSentence } from "../utils/verdict";

export default function VideoResult({ result, isDark = false }) {
  const [selectedFrameIdx, setSelectedFrameIdx] = useState(null);

  useEffect(() => {
    if (!result?.frame_scores?.length) {
      setSelectedFrameIdx(null);
      return;
    }
    const peak = result.frame_scores.reduce((best, cur) => {
      return Number(cur.fake_probability ?? -1) > Number(best.fake_probability ?? -1) ? cur : best;
    }, result.frame_scores[0]);
    setSelectedFrameIdx(peak.frame_index);
  }, [result]);

  if (!result) return null;

  const faceScoreText =
    result.face_verdict === "NO_FACE"
      ? "Not available"
      : formatPercent(result.face_fake_probability, 1);

  return (
    <div className="space-y-5">
      <VerdictBanner
        verdict={result.verdict}
        confidence={result.confidence}
        explanation={getVideoVerdictSentence(result)}
        contextLabel="Video analysis result"
      />

      {result.quality_warning && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div>
            <p className="font-semibold">Video quality warning</p>
            <p className="mt-0.5 text-xs leading-relaxed opacity-90">{result.quality_warning}</p>
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <article className="rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <ScanFace className="h-4 w-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />
              Face check
            </h3>
            <VerdictBadge verdict={result.face_verdict || "NO_FACE"} compact />
          </div>
          <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-slate-100">
            {faceScoreText}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            EfficientNet-B0 · Faces detected:{" "}
            <strong className="text-slate-700 tabular-nums dark:text-slate-200">
              {result.faces_detected ?? "Not available"} / {result.frames_analyzed ?? "Not available"}
            </strong>
          </p>
        </article>

        <article className="rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <ImageIcon className="h-4 w-4 text-blue-600 dark:text-sky-400" aria-hidden="true" />
              Full-frame check
            </h3>
            <VerdictBadge verdict={result.scene_verdict || "UNVERIFIED"} compact />
          </div>
          <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-slate-100">
            {formatPercent(result.aigc_fake_probability, 1)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            CLIP ViT-B/32 mean score across full sampled frames (not background alone)
          </p>
        </article>
      </div>

      <HeatmapViewer
        faceHeatmap={result.face_heatmap}
        sceneHeatmap={result.scene_heatmap}
        heatmapNote={result.heatmap_note}
        faceVerdict={result.face_verdict}
      />

      <FrameTimeline
        frameScores={result.frame_scores}
        selectedFrameIdx={selectedFrameIdx}
        onSelectFrame={setSelectedFrameIdx}
        isDark={isDark}
      />

      <details className="group rounded-2xl border border-[#c6d6e8] bg-[#eef4fb] p-5 text-xs text-slate-600 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-400">
        <summary className="flex cursor-pointer list-none items-center justify-between rounded-md text-sm font-bold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:text-slate-100">
          Technical details
          <ChevronDown className="h-4 w-4 text-slate-500 transition group-open:rotate-180" aria-hidden="true" />
        </summary>
        <dl className="mt-4 grid gap-3 border-t border-[#c6d6e8] pt-4 dark:border-[#223352] sm:grid-cols-2">
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Pipeline model</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 dark:text-slate-100">
              {result.model_used || "Not available"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Mean blur score</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {formatNumber(result.mean_blur_score, 2)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Combined score</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {formatPercent(result.mean_fake_probability, 1)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500 dark:text-slate-400">Frames analyzed / Faces detected</dt>
            <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {result.frames_analyzed ?? "Not available"} / {result.faces_detected ?? "Not available"}
            </dd>
          </div>
        </dl>
      </details>
    </div>
  );
}