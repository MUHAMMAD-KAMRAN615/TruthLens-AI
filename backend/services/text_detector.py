import re
import torch
from pathlib import Path
from transformers import AutoTokenizer, AutoModelForSequenceClassification

MODELS_DIR = Path(__file__).resolve().parent.parent / "models" / "transformers"


def detect_language(text: str) -> str:
    # Detect Arabic/Urdu script Unicode blocks
    urdu_chars = len(re.findall(r"[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]", text))
    return "ur" if urdu_chars >= max(3, int(len(text) * 0.15)) else "en"


def split_sentences(text: str) -> list[str]:
    # Split on English (. ! ?) and Urdu (۔ ؟) sentence endings or newlines
    parts = re.split(r"(?<=[.!?۔؟])\s+|\n+", text.strip())
    return [p.strip() for p in parts if p.strip()]


class TextDetectorService:
    def __init__(self, device: str = "cpu"):
        self.device = torch.device(device)
        self.models = {}
        self.tokenizers = {}

    def load(self):
        configs = {
            "en": MODELS_DIR / "distilroberta_english",
            "ur": MODELS_DIR / "xlm_roberta_urdu",
        }
        for lang, path in configs.items():
            if path.exists():
                self.tokenizers[lang] = AutoTokenizer.from_pretrained(str(path))
                model = AutoModelForSequenceClassification.from_pretrained(str(path)).to(self.device)
                model.eval()
                self.models[lang] = model
            else:
                print(f"[WARNING] Missing text model folder: {path}")

    @torch.inference_mode()
    def _batch_fake_probs(self, lang: str, texts: list[str]) -> list[float]:
        inputs = self.tokenizers[lang](
            texts, return_tensors="pt", truncation=True, max_length=512, padding=True
        ).to(self.device)
        logits = self.models[lang](**inputs).logits
        probs = torch.softmax(logits, dim=-1)[:, 1].cpu().tolist()
        return [float(p) for p in probs]

    @torch.inference_mode()
    def _explain_sentences(
        self, lang: str, text: str, base_fake_prob: float, max_sentences: int = 20
    ) -> list[dict]:
        sentences = split_sentences(text)
        if len(sentences) < 2:
            return []

        capped = sentences[:max_sentences]
        variants = [
            " ".join(s for j, s in enumerate(capped) if j != i)
            for i in range(len(capped))
        ]
        without_probs = self._batch_fake_probs(lang, variants)

        explanations = []
        for idx, (sent, prob_without) in enumerate(zip(capped, without_probs)):
            impact = base_fake_prob - prob_without
            direction = "FAKE" if impact > 0.005 else ("REAL" if impact < -0.005 else "NEUTRAL")
            explanations.append({
                "index": idx,
                "sentence": sent,
                "impact": round(impact, 4),
                "prob_without": round(prob_without, 4),
                "direction": direction,
            })

        return explanations

    @torch.inference_mode()
    def predict(
        self,
        text: str,
        abstain_threshold: float = 0.55,
        explain: bool = True,
        max_sentences: int = 20,
    ):
        lang = detect_language(text)
        if lang not in self.models:
            raise RuntimeError(f"Model for language '{lang}' is not loaded.")

        inputs = self.tokenizers[lang](
            text, return_tensors="pt", truncation=True, max_length=512, padding=True
        ).to(self.device)
        logits = self.models[lang](**inputs).logits
        probs = torch.softmax(logits, dim=-1)[0].cpu().tolist()

        # Convention: 0 = REAL, 1 = FAKE
        prob_real, prob_fake = float(probs[0]), float(probs[1])
        confidence = max(prob_real, prob_fake)

        if confidence < abstain_threshold:
            verdict = "UNVERIFIED"
        else:
            verdict = "FAKE" if prob_fake >= prob_real else "REAL"

        sentence_explanations = []
        explanation_note = None
        if explain:
            sentence_explanations = self._explain_sentences(
                lang, text, prob_fake, max_sentences=max_sentences
            )
            if sentence_explanations:
                explanation_note = (
                    "Highlights show which sentences changed the model's score when removed; "
                    "they indicate model sensitivity, not proof that a claim is true or false."
                )

        return {
            "verdict": verdict,
            "confidence": round(confidence, 4),
            "language": lang,
            "model_used": "distilroberta_english" if lang == "en" else "xlm_roberta_urdu",
            "probabilities": {"REAL": round(prob_real, 4), "FAKE": round(prob_fake, 4)},
            "sentence_explanations": sentence_explanations,
            "explanation_note": explanation_note,
        }