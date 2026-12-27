import { useEffect, useState } from "react";
import { Columns2, Download, Info, SlidersHorizontal } from "lucide-react";
import { formatPercent } from "../utils/verdict";

export default function HeatmapViewer({
  faceHeatmap,
  sceneHeatmap,
  heatmapNote,
  faceVerdict,
}) {
  const hasFace = Boolean(faceHeatmap?.original_image && faceHeatmap?.heatmap_image);
  const hasScene = Boolean(sceneHeatmap?.original_image && sceneHeatmap?.heatmap_image);

  const [tab, setTab] = useState(hasFace ? "face" : "scene");
  const [viewMode, setViewMode] = useState("side"); // "side" | "split"
  const [opacity, setOpacity] = useState(0.65);
  const [splitPos, setSplitPos] = useState(50);

  useEffect(() => {
    if (hasFace) setTab("face");
    else if (hasScene) setTab("scene");
  }, [hasFace, hasScene]);

  const active = tab === "face" ? faceHeatmap : sceneHeatmap;
  const downloadExt = active?.heatmap_image?.startsWith("data:image/jpeg")
    ? "jpg"
    : "png";

  return (
    <section
      aria-labelledby="heatmap-heading"
      className="space-y-4 rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 id="heatmap-heading" className="text-base font-bold text-slate-900 dark:text-slate-100">
            Model focus heatmap
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Highlights image regions that influenced the highest-scoring sampled frame.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-1 text-xs dark:border-[#223352] dark:bg-[#0f1a2e]">
          <button
            type="button"
            onClick={() => setTab("face")}
            disabled={!hasFace}
            className={`rounded-lg px-3 py-1 font-semibold transition disabled:opacity-40 ${
              tab === "face"
                ? "bg-blue-600 text-white"
                : "text-slate-700 hover:text-slate-900 dark:text-slate-300"
            }`}
          >
            Face check
          </button>
          <button
            type="button"
            onClick={() => setTab("scene")}
            disabled={!hasScene}
            className={`rounded-lg px-3 py-1 font-semibold transition disabled:opacity-40 ${
              tab === "scene"
                ? "bg-blue-600 text-white"
                : "text-slate-700 hover:text-slate-900 dark:text-slate-300"
            }`}
          >
            Full frame
          </button>
        </div>
      </div>

      {!hasFace && !hasScene ? (
        <p className="rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-4 text-xs text-slate-600 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-400">
          {faceVerdict === "NO_FACE"
            ? "No face heatmap available because no face was detected in the sampled frames."
            : "Heatmap images are not available for this video."}
        </p>
      ) : !active ? (
        <p className="rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-4 text-xs text-slate-600 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-400">
          Heatmap not available for this model tab.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c6d6e8] bg-[#eef4fb] px-3.5 py-2.5 text-xs dark:border-[#223352] dark:bg-[#0f1a2e]">
            <span className="font-semibold text-slate-700 tabular-nums dark:text-slate-200">
              Frame #{active.frame_index} · Score: {formatPercent(active.score, 1)}
            </span>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-lg border border-[#c6d6e8] bg-white p-0.5 dark:border-[#223352] dark:bg-[#132038]">
                <button
                  type="button"
                  onClick={() => setViewMode("side")}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
                    viewMode === "side"
                      ? "bg-blue-600 text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <Columns2 className="h-3 w-3" aria-hidden="true" />
                  Side-by-side
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("split")}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold ${
                    viewMode === "split"
                      ? "bg-blue-600 text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                  Split view
                </button>
              </div>

              <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Opacity
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                  className="w-20 accent-blue-600"
                />
              </label>

              <a
                href={active.heatmap_image}
                download={`truthlens_${tab}_frame_${active.frame_index ?? "peak"}.${downloadExt}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#c6d6e8] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-[#223352] dark:bg-[#132038] dark:text-slate-200 dark:hover:bg-[#1a2b4a]"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                Download
              </a>
            </div>
          </div>

          {viewMode === "side" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <figure className="space-y-1.5">
                <div className="overflow-hidden rounded-xl border border-[#c6d6e8] bg-slate-900 dark:border-[#223352]">
                  <img
                    src={active.original_image}
                    alt="Original sampled frame"
                    className="h-56 w-full object-contain"
                  />
                </div>
                <figcaption className="text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                  Original sampled frame
                </figcaption>
              </figure>

              <figure className="space-y-1.5">
                <div className="relative overflow-hidden rounded-xl border border-[#c6d6e8] bg-slate-900 dark:border-[#223352]">
                  <img
                    src={active.original_image}
                    alt="Frame under heatmap overlay"
                    className="h-56 w-full object-contain"
                  />
                  <img
                    src={active.heatmap_image}
                    alt="Model focus heatmap overlay"
                    style={{ opacity }}
                    className="pointer-events-none absolute inset-0 h-56 w-full object-contain mix-blend-screen"
                  />
                </div>
                <figcaption className="text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                  Heatmap overlay ({Math.round(opacity * 100)}%)
                </figcaption>
              </figure>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="relative mx-auto max-w-md overflow-hidden rounded-xl border border-[#c6d6e8] bg-slate-900 dark:border-[#223352]">
                <img
                  src={active.original_image}
                  alt="Original frame"
                  className="h-64 w-full object-contain"
                />
                <div
                  className="pointer-events-none absolute inset-0 overflow-hidden"
                  style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                >
                  <img
                    src={active.heatmap_image}
                    alt="Split heatmap"
                    style={{ opacity }}
                    className="h-64 w-full object-contain mix-blend-screen"
                  />
                </div>
              </div>
              <div className="mx-auto flex max-w-md items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                <span>Heatmap</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={splitPos}
                  onChange={(e) => setSplitPos(Number(e.target.value))}
                  aria-label="Split view divider position"
                  className="flex-1 accent-blue-600"
                />
                <span>Original</span>
              </div>
            </div>
          )}
        </>
      )}

      <div className="flex items-start gap-2 rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-3 text-xs text-slate-600 dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-sky-400" aria-hidden="true" />
        <p>{heatmapNote || "Heatmaps show where the model focused, not proof of manipulation."}</p>
      </div>
    </section>
  );
}