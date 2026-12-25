import html
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from typing import Dict, List

TRUSTED_PUBLISHERS = [
    "dawn", "geo news", "geo.tv", "ary news", "tribune", "express tribune",
    "bbc", "reuters", "associated press", "ap news", "app", "pid",
    "al jazeera", "the news", "samaa", "dunya news", "jang", "afd.fr",
    "un.org", "who.int", "worldbank.org",
]

STOPWORDS = {
    "the", "is", "are", "was", "were", "in", "on", "at", "of", "to", "a",
    "an", "and", "or", "for", "that", "this", "with", "as", "by", "from",
    "while", "many", "more", "such", "also", "can", "into", "not", "today",
    "breaking", "news", "will", "has", "have", "had", "been", "said",
}

URDU_STOPWORDS = {
    "آج", "کل", "ہے", "ہیں", "تھا", "تھی", "تھے", "ہو", "رہا", "رہی", "رہے",
    "میں", "سے", "کو", "کا", "کی", "کے", "نے", "پر", "اور", "بھی", "ایک",
    "یہ", "وہ", "اس", "ان", "کر", "دیا", "گیا", "گئی", "گئے",
}

CONTRADICT_MARKERS = [
    "fake", "false", "hoax", "debunk", "misleading", "no truth",
    "did not", "didn't", "does not", "doesn't", "never", "not true",
    "no evidence", "denies", "denied", "unfounded", "fabricated",
    "جھوٹ", "غلط", "جعلی", "تردید", "بے بنیاد",
]


def _detect_is_urdu(text: str) -> bool:
    return bool(re.search(r"[\u0600-\u06FF]", text))


def _build_keyword_query(claim_text: str, is_urdu: bool, max_words: int = 8) -> str:
    clean = re.sub(r"[^\w\s\u0600-\u06FF]", " ", claim_text).strip()
    words = [w for w in clean.split() if len(w) > 2]
    if is_urdu:
        words = [w for w in words if w not in URDU_STOPWORDS]
    else:
        words = [w for w in words if w.lower() not in STOPWORDS]
    return " ".join(words[:max_words])


def _extract_exact_phrase(claim_text: str) -> str:
    first_sentence = re.split(r"[.!?۔]\s*", claim_text.strip())[0]
    words = first_sentence.split()
    return " ".join(words[:12])


def _is_recent(pub_date_str: str, max_days: int = 30) -> bool:
    if not pub_date_str:
        return False
    try:
        dt = parsedate_to_datetime(pub_date_str)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        age_days = (datetime.now(timezone.utc) - dt).days
        return age_days <= max_days
    except Exception:
        return False


def _infer_stance(claim_text: str, text_to_check: str) -> str:
    lower = text_to_check.lower()
    if any(k in lower for k in CONTRADICT_MARKERS):
        return "contradicting"

    if "fact check" in lower and re.search(r"\b(not|no|never|nor)\b", lower):
        return "contradicting"

    all_claim_tokens = re.findall(r"[\w\u0600-\u06FF]{3,}", claim_text.lower())
    claim_tokens = {
        t for t in all_claim_tokens
        if t not in STOPWORDS and t not in URDU_STOPWORDS
    }
    target_tokens = set(re.findall(r"[\w\u0600-\u06FF]{3,}", lower))
    if not claim_tokens:
        return "neutral"

    overlap = len(claim_tokens & target_tokens)
    overlap_ratio = overlap / len(claim_tokens)

    if overlap >= 3 and overlap_ratio >= 0.6:
        return "supporting"
    return "neutral"


def _search_duckduckgo_web(claim_text: str, max_results: int = 4) -> List[Dict]:
    phrase = _extract_exact_phrase(claim_text)
    if not phrase or len(phrase.split()) < 4:
        return []

    encoded = urllib.parse.quote(f'"{phrase}"')
    url = f"https://html.duckduckgo.com/html/?q={encoded}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
            )
        },
    )

    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            page = resp.read().decode("utf-8", errors="ignore")
    except Exception as exc:
        print(f"[WARNING] Web exact-match lookup failed: {exc}")
        return []

    link_pattern = re.compile(
        r'<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>(.*?)</a>',
        re.DOTALL,
    )
    snippet_pattern = re.compile(
        r'<a[^>]*class="result__snippet"[^>]*>(.*?)</a>',
        re.DOTALL,
    )

    links = link_pattern.findall(page)
    snippets = [
        re.sub(r"<.*?>", "", html.unescape(s)).strip()
        for s in snippet_pattern.findall(page)
    ]

    results: List[Dict] = []
    for idx, (raw_href, raw_title) in enumerate(links[:max_results]):
        actual_url = html.unescape(raw_href)
        parsed = urllib.parse.urlparse(actual_url)
        uddg = urllib.parse.parse_qs(parsed.query).get("uddg")
        if uddg:
            actual_url = uddg[0]

        title = re.sub(r"<.*?>", "", html.unescape(raw_title)).strip()
        domain = urllib.parse.urlparse(actual_url).netloc.replace("www.", "") or "Web Source"
        snippet = snippets[idx] if idx < len(snippets) else None
        stance = _infer_stance(claim_text, f"{title} {snippet or ''}")

        results.append(
            {
                "title": title,
                "url": actual_url,
                "publisher": domain,
                "stance": stance,
                "snippet": snippet,
                "_trusted": any(tp in domain.lower() for tp in TRUSTED_PUBLISHERS),
            }
        )

    return results


def _search_google_news_rss(
    claim_text: str, is_urdu: bool, max_results: int = 5, max_days: int = 30
) -> List[Dict]:
    query = _build_keyword_query(claim_text, is_urdu, max_words=8)
    if not query:
        return []

    encoded_q = urllib.parse.quote(f"{query} when:{max_days}d")
    if is_urdu:
        rss_url = f"https://news.google.com/rss/search?q={encoded_q}&hl=ur&gl=PK&ceid=PK:ur"
    else:
        rss_url = f"https://news.google.com/rss/search?q={encoded_q}&hl=en-PK&gl=PK&ceid=PK:en"

    req = urllib.request.Request(
        rss_url,
        headers={"User-Agent": "Mozilla/5.0 (compatible; TruthLensAI/1.5)"},
    )

    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            xml_data = resp.read()
    except Exception as exc:
        print(f"[WARNING] Google News RSS lookup failed: {exc}")
        return []

    results: List[Dict] = []
    try:
        root = ET.fromstring(xml_data)
        for item in root.findall("./channel/item")[: max_results * 3]:
            pub_date = (item.findtext("pubDate") or "").strip()
            if not _is_recent(pub_date, max_days=max_days):
                continue

            raw_title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            pub_el = item.find("source")
            publisher = (pub_el.text or "Unknown").strip() if pub_el is not None else "Unknown"

            title = raw_title
            if publisher != "Unknown" and raw_title.endswith(f" - {publisher}"):
                title = raw_title[: -(len(publisher) + 3)].strip()

            stance = _infer_stance(claim_text, title)
            results.append(
                {
                    "title": title,
                    "url": link,
                    "publisher": publisher,
                    "stance": stance,
                    "snippet": f"Published: {pub_date}" if pub_date else None,
                    "_trusted": any(tp in publisher.lower() for tp in TRUSTED_PUBLISHERS),
                }
            )
    except ET.ParseError as exc:
        print(f"[WARNING] Failed to parse RSS XML: {exc}")
        return []

    return results


def verify_with_sources(claim_text: str, max_results: int = 5) -> List[Dict]:
    is_urdu = _detect_is_urdu(claim_text)

    combined = _search_duckduckgo_web(claim_text, max_results=max_results)
    rss_hits = _search_google_news_rss(claim_text, is_urdu, max_results=max_results)

    seen_urls = {r["url"] for r in combined}
    for hit in rss_hits:
        if hit["url"] not in seen_urls:
            combined.append(hit)
            seen_urls.add(hit["url"])

    combined.sort(key=lambda r: (not r["_trusted"], r["stance"] == "neutral"))
    trimmed = combined[:max_results]
    for r in trimmed:
        r.pop("_trusted", None)
    return trimmed