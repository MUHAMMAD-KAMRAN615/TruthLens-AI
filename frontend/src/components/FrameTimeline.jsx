import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from "recharts";
import { formatNumber, formatPercent } from "../utils/verdict";

export default function FrameTimeline({
  frameScores = [],
  selectedFrameIdx,
  onSelectFrame,
  isDark = false,
}) {
  if (!Array.isArray(frameScores) || frameScores.length === 0) return null;

  const selectedFrame =
    frameScores.find((f) => f.frame_index === selectedFrameIdx) || frameScores[0];

  const axisColor = isDark ? "#94a3b8" : "#475569";
  const gridColor = isDark ? "#1e2d45" : "#d7e3f1";

  return (
    <section
      aria-labelledby="timeline-heading"
      className="space-y-4 rounded-2xl border border-[#c6d6e8] bg-white p-5 shadow-2xs dark:border-[#223352] dark:bg-[#132038] sm:p-6"
    >
      <div>
        <h3 id="timeline-heading" className="text-base font-bold text-slate-900 dark:text-slate-100">
          Frame timeline
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Select any sampled frame to inspect its face score, full-frame score, and sharpness.
        </p>
      </div>

      <div role="group" aria-label="Sampled video frames" className="flex flex-wrap gap-2">
        {frameScores.map((frame) => {
          const isSelected = frame.frame_index === selectedFrame.frame_index;
          return (
            <button
              key={frame.frame_index}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectFrame(frame.frame_index)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                isSelected
                  ? "border-blue-600 bg-blue-600 text-white"
                  : "border-[#c6d6e8] bg-[#eef4fb] text-slate-700 hover:bg-[#e1ecf8] dark:border-[#223352] dark:bg-[#0f1a2e] dark:text-slate-300 dark:hover:bg-[#192844]"
              }`}
            >
              Frame {frame.frame_index} · {formatPercent(frame.fake_probability, 0)}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#c6d6e8] bg-[#eef4fb] p-4 text-xs dark:border-[#223352] dark:bg-[#0f1a2e] sm:grid-cols-4">
        <div>
          <p className="text-slate-500 dark:text-slate-400">Selected frame</p>
          <p className="mt-0.5 font-bold text-slate-900 tabular-nums dark:text-slate-100">
            #{selectedFrame.frame_index}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">Face check score</p>
          <p className="mt-0.5 font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {formatPercent(selectedFrame.face_fake_probability, 1)}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">Full-frame score</p>
          <p className="mt-0.5 font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {formatPercent(selectedFrame.aigc_fake_probability, 1)}
          </p>
        </div>
        <div>
          <p className="text-slate-500 dark:text-slate-400">Blur score</p>
          <p className="mt-0.5 font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {formatNumber(selectedFrame.blur_score, 1)}
            {selectedFrame.blur_score !== null && selectedFrame.blur_score !== undefined && (
              <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                ({selectedFrame.is_blurry ? "Blurry" : "Clear"})
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="h-60 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={frameScores}
            onClick={(state) => {
              if (state?.activeLabel !== undefined && state?.activeLabel !== null) {
                onSelectFrame(Number(state.activeLabel));
              }
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
            <XAxis dataKey="frame_index" tick={{ fontSize: 12, fill: axisColor }} />
            <YAxis
              domain={[0, 1]}
              tick={{ fontSize: 12, fill: axisColor }}
              tickFormatter={(v) => `${Math.round(v * 100)}%`}
            />
            <Tooltip
              formatter={(value, name) => [formatPercent(value, 1), name]}
              labelFormatter={(label) => `Frame #${label}`}
              contentStyle={{
                borderRadius: "10px",
                backgroundColor: isDark ? "#0d182b" : "#ffffff",
                borderColor: isDark ? "#223352" : "#cbd5e1",
                color: isDark ? "#f1f5f9" : "#0f172a",
                fontSize: "12px",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }} />
            <ReferenceLine x={selectedFrame.frame_index} stroke="#2563eb" strokeDasharray="4 4" strokeWidth={1.5} />
            <Line
              type="monotone"
              name="Face check (EfficientNet-B0)"
              dataKey="face_fake_probability"
              stroke="#3b82f6"
              strokeWidth={2}
              connectNulls
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
            <Line
              type="monotone"
              name="Full-frame check (CLIP ViT)"
              dataKey="aigc_fake_probability"
              stroke="#8b5cf6"
              strokeWidth={2}
              connectNulls
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}