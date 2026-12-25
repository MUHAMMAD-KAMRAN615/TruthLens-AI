export function normalizeStance(stance) {
  const s = String(stance || "").toLowerCase();
  if (s === "supporting" || s === "supports") return "supports";
  if (s === "contradicting" || s === "contradicts" || s === "disputes") return "contradicts";
  return "other";
}

export function getSafeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function publisherKey(source) {
  const pub = String(source?.publisher || "").trim().toLowerCase();
  if (pub && pub !== "unknown") return pub;
  const safe = getSafeUrl(source?.url);
  if (safe) {
    try {
      return new URL(safe).hostname.replace(/^www\./, "").toLowerCase();
    } catch {
      return "unknown";
    }
  }
  return "unknown";
}

export function summarizeSources(sources = []) {
  if (!Array.isArray(sources) || sources.length === 0) {
    return {
      tone: "empty",
      text: "No matching sources found. This does not mean the headline is false. Please verify from other sources.",
      supportsPublishers: 0,
      contradictsPublishers: 0,
      otherPublishers: 0,
      totalPublishers: 0,
    };
  }

  const supportSet = new Set();
  const contradictSet = new Set();
  const otherSet = new Set();
  const allSet = new Set();
  let supportArticles = 0;
  let contradictArticles = 0;

  for (const src of sources) {
    const key = publisherKey(src);
    const bucket = normalizeStance(src.stance);
    allSet.add(key);
    if (bucket === "supports") {
      supportSet.add(key);
      supportArticles += 1;
    } else if (bucket === "contradicts") {
      contradictSet.add(key);
      contradictArticles += 1;
    } else {
      otherSet.add(key);
    }
  }

  const supportsPublishers = supportSet.size;
  const contradictsPublishers = contradictSet.size;
  const otherPublishers = otherSet.size;
  const totalPublishers = allSet.size;

  const formatCount = (pubs, articles) => {
    const base = pubs === 1 ? "1 source" : `${pubs} sources`;
    return articles > pubs ? `${base} (${articles} articles)` : base;
  };

  if (supportsPublishers > 0 && contradictsPublishers > 0) {
    return { tone: "mixed", text: "Sources disagree", supportsPublishers, contradictsPublishers, otherPublishers, totalPublishers };
  }
  if (supportsPublishers > 0) {
    return { tone: "supports", text: `Supported by ${formatCount(supportsPublishers, supportArticles)}`, supportsPublishers, contradictsPublishers, otherPublishers, totalPublishers };
  }
  if (contradictsPublishers > 0) {
    return { tone: "contradicts", text: `Disputed by ${formatCount(contradictsPublishers, contradictArticles)}`, supportsPublishers, contradictsPublishers, otherPublishers, totalPublishers };
  }
  return { tone: "other", text: "Related coverage found, not confirmed", supportsPublishers, contradictsPublishers, otherPublishers, totalPublishers };
}

export function getVerdictSourceConflict(verdict, summary) {
  if (!verdict || !summary || summary.tone === "empty") return null;

  if (verdict === "FAKE" && summary.supportsPublishers > 0 && summary.contradictsPublishers === 0) {
    return "Notice: The text model flagged the writing style as likely fake, but matching sources support this claim. Review the articles below carefully.";
  }
  if (verdict === "REAL" && summary.contradictsPublishers > 0) {
    return "Notice: The text model found the writing style typical of regular reporting, but at least one source disputes this claim. Please verify from other sources.";
  }
  if (verdict === "REAL" && summary.supportsPublishers === 0) {
    return "No supporting sources were found for this claim. Because the text model only judges writing style, please verify from other sources.";
  }
  return null;
}