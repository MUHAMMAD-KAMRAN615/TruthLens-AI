import {
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  HelpCircle,
  Ban,
} from "lucide-react";
import { formatPercent, getVerdictMeta } from "../utils/verdict";

const ICONS = {
  REAL: CheckCircle2,
  FAKE: AlertTriangle,
  SCENE_SUSPECTED_AI: Sparkles,
  BACKGROUND_FAKE: Sparkles,
  UNVERIFIED: HelpCircle,
  NO_FACE: Ban,
};

export default function VerdictBanner({
  verdict,
  confidence,
  explanation,
  contextLabel,
}) {
  const meta = getVerdictMeta(verdict);
  const Icon = ICONS[verdict] || HelpCircle;
  const hideConfidence = verdict === "UNVERIFIED" || verdict === "NO_FACE";

  return (
    <section
      aria-label="Primary verdict"
      className={`rounded-2xl border p-5 sm:p-6 ${meta.banner}`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3.5">
          <Icon className={`mt-0.5 h-7 w-7 shrink-0 ${meta.iconColor}`} aria-hidden="true" />
          <div>
            {contextLabel && (
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-80">
                {contextLabel}
              </p>
            )}
            <h2 className="mt-0.5 text-2xl font-extrabold tracking-tight">
              {meta.label}
            </h2>
            {explanation && (
              <p className="mt-1.5 max-w-2xl text-sm leading-relaxed opacity-90">
                {explanation}
              </p>
            )}
          </div>
        </div>

        {!hideConfidence && (
          <div className="shrink-0 rounded-xl border border-current/15 bg-white/85 px-4 py-3 text-right dark:bg-[#0d182b]/80">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
              Model confidence
            </p>
            <p className="mt-0.5 text-2xl font-extrabold text-slate-900 tabular-nums dark:text-slate-100">
              {formatPercent(confidence, 1)}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}