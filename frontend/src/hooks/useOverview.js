import { useCallback, useEffect, useState } from "react";
import { checkHealth, getAnalytics, getHistory, getStats } from "../api/client";

const EMPTY_ANALYTICS = {
  total_checks: 0,
  by_verdict: { REAL: 0, FAKE: 0, SCENE_SUSPECTED_AI: 0, UNVERIFIED: 0 },
  by_modality: { text: 0, video: 0 },
  by_language: { en: 0, ur: 0, video: 0 },
  daily_checks: [],
};

function normalizeAnalytics(raw) {
  const rawVerdict = raw?.by_verdict || {};
  const real = Number(rawVerdict.REAL || 0);
  const fake = Number(rawVerdict.FAKE || 0);
  const sceneAi =
    Number(rawVerdict.SCENE_SUSPECTED_AI || 0) +
    Number(rawVerdict.BACKGROUND_FAKE || 0);

  let unverified = Number(rawVerdict.UNVERIFIED || 0);
  for (const [key, val] of Object.entries(rawVerdict)) {
    if (!["REAL", "FAKE", "SCENE_SUSPECTED_AI", "BACKGROUND_FAKE", "UNVERIFIED"].includes(key)) {
      unverified += Number(val || 0);
    }
  }

  return {
    total_checks: real + fake + sceneAi + unverified,
    by_verdict: { REAL: real, FAKE: fake, SCENE_SUSPECTED_AI: sceneAi, UNVERIFIED: unverified },
    by_modality: {
      text: Number(raw?.by_modality?.text || 0),
      video: Number(raw?.by_modality?.video || 0),
    },
    by_language: {
      en: Number(raw?.by_language?.en || 0),
      ur: Number(raw?.by_language?.ur || 0),
      video: Number(raw?.by_language?.video || 0),
    },
    daily_checks: Array.isArray(raw?.daily_checks) ? raw.daily_checks : [],
  };
}

export function useOverview(historyLimit = 100) {
  const [health, setHealth] = useState(null);
  const [analytics, setAnalytics] = useState(EMPTY_ANALYTICS);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [h, hist, analyticsData] = await Promise.all([
        checkHealth(),
        getHistory(historyLimit),
        getAnalytics(7).catch(() => getStats()),
      ]);
      setHealth(h);
      setHistory(Array.isArray(hist?.items) ? hist.items : []);
      setAnalytics(normalizeAnalytics(analyticsData));
    } catch (err) {
      setHealth(null);
      setError(err?.message || "Could not reach the backend API.");
    } finally {
      setLoading(false);
    }
  }, [historyLimit]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return {
    health,
    isOnline: Boolean(health),
    stats: analytics,
    analytics,
    history,
    loading,
    error,
    refresh,
  };
}