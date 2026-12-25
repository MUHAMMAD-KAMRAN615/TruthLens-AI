import { summarizeSources } from "./sources";

export function formatPercent(value, decimals = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "Not available";
  }
  return `${(Number(value) * 100).toFixed(decimals)}%`;
}

export function formatNumber(value, decimals = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "Not available";
  }
  return Number(value).toFixed(decimals);
}

const VERDICT_META = {
  REAL: {
    label: "Likely real",
    badge:
      "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300",
    banner:
      "border-emerald-300 bg-emerald-50/90 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-100",
    iconColor: "text-emerald-600 dark:text-emerald-400",
    bar: "bg-emerald-600 dark:bg-emerald-500",
  },
  FAKE: {
    label: "Likely fake",
    badge:
      "border-red-300 bg-red-50 text-red-800 dark:border-red-500/40 dark:bg-red-500/15 dark:text-red-300",
    banner:
      "border-red-300 bg-red-50/90 text-red-950 dark:border-red-500/40 dark:bg-red-950/50 dark:text-red-100",
    iconColor: "text-red-600 dark:text-red-400",
    bar: "bg-red-600 dark:bg-red-500",
  },
  SCENE_SUSPECTED_AI: {
    label: "Scene suspected AI",
    badge:
      "border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-500/40 dark:bg-violet-500/15 dark:text-violet-300",
    banner:
      "border-violet-300 bg-violet-50/90 text-violet-950 dark:border-violet-500/40 dark:bg-violet-950/50 dark:text-violet-100",
    iconColor: "text-violet-600 dark:text-violet-400",
    bar: "bg-violet-600 dark:bg-violet-500",
  },
  UNVERIFIED: {
    label: "Couldn't verify",
    badge:
      "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300",
    banner:
      "border-amber-300 bg-amber-50/90 text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-100",
    iconColor: "text-amber-600 dark:text-amber-400",
    bar: "bg-amber-500",
  },
  NO_FACE: {
    label: "No face found",
    badge:
      "border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
    banner:
      "border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100",
    iconColor: "text-slate-500 dark:text-slate-400",
    bar: "bg-slate-500",
  },
};

export function getVerdictMeta(verdict) {
  if (verdict === "BACKGROUND_FAKE") return VERDICT_META.SCENE_SUSPECTED_AI;
  return VERDICT_META[verdict] || VERDICT_META.UNVERIFIED;
}

export function getTextVerdictSentence(result) {
  if (!result) return "";
  if (result.verdict === "REAL") {
    const summary = summarizeSources(result.sources || []);
    if (summary.supportsPublishers === 0) {
      return "The writing patterns look typical of regular reporting, but no supporting sources were found. Please verify from other sources.";
    }
    return "The writing patterns look typical of regular reporting; this model judges style and is not a fact-check.";
  }
  if (result.verdict === "FAKE") {
    return "The writing patterns resemble sensational or misleading text; this model judges style and is not a fact-check.";
  }
  return "This claim could not be verified confidently from writing patterns and recent sources. Please verify from other sources.";
}

export function getVideoVerdictSentence(result) {
  if (!result) return "";
  if (result.verdict === "FAKE") {
    return "The face check detected strong visual patterns commonly linked to face-swap or facial manipulation.";
  }
  if (result.verdict === "SCENE_SUSPECTED_AI") {
    return "No facial manipulation was flagged, but the full-frame model detected patterns associated with AI-generated video scenes.";
  }
  if (result.verdict === "REAL") {
    return "Neither the face check nor the full-frame check crossed the manipulation threshold on the sampled frames.";
  }
  return "Video quality, blur, or missing faces prevented a reliable verdict on this clip.";
}