import {
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  HelpCircle,
  Ban,
} from "lucide-react";
import { getVerdictMeta } from "../utils/verdict";

const ICONS = {
  REAL: CheckCircle2,
  FAKE: AlertTriangle,
  SCENE_SUSPECTED_AI: Sparkles,
  BACKGROUND_FAKE: Sparkles,
  UNVERIFIED: HelpCircle,
  NO_FACE: Ban,
};

export default function VerdictBadge({ verdict, compact = false }) {
  const meta = getVerdictMeta(verdict);
  const Icon = ICONS[verdict] || HelpCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold whitespace-nowrap ${
        compact ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs"
      } ${meta.badge}`}
    >
      <Icon className={compact ? "h-3 w-3 shrink-0" : "h-3.5 w-3.5 shrink-0"} aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}