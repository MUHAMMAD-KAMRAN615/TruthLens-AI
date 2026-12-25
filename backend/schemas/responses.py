from pydantic import BaseModel, Field
from typing import List, Optional, Dict


class SourceEvidence(BaseModel):
    title: str
    url: str
    publisher: str
    stance: str = "neutral"
    snippet: Optional[str] = None


class SentenceExplanation(BaseModel):
    index: int
    sentence: str
    impact: float
    prob_without: float
    direction: str  # "FAKE" | "REAL" | "NEUTRAL"


class TextPredictionResponse(BaseModel):
    id: int
    verdict: str
    confidence: float
    language: str
    model_used: str
    probabilities: Dict[str, float]
    sentence_explanations: List[SentenceExplanation] = Field(default_factory=list)
    explanation_note: Optional[str] = None
    sources: List[SourceEvidence] = Field(default_factory=list)
    timestamp: str


class FrameScore(BaseModel):
    frame_index: int
    fake_probability: float
    face_fake_probability: Optional[float] = None
    aigc_fake_probability: Optional[float] = None
    blur_score: Optional[float] = None
    is_blurry: Optional[bool] = None


class HeatmapData(BaseModel):
    frame_index: int
    score: float
    original_image: str
    heatmap_image: str
    overlay_image: str


class VideoPredictionResponse(BaseModel):
    id: int
    verdict: str                           # "REAL" | "FAKE" | "SCENE_SUSPECTED_AI" | "UNVERIFIED"
    confidence: float
    mean_fake_probability: float
    face_fake_probability: Optional[float] = None
    aigc_fake_probability: Optional[float] = None
    face_verdict: Optional[str] = None     # "REAL" | "FAKE" | "NO_FACE" | "UNVERIFIED"
    scene_verdict: Optional[str] = None    # "REAL" | "SCENE_SUSPECTED_AI" | "UNVERIFIED"
    mean_blur_score: Optional[float] = None
    quality_warning: Optional[str] = None
    frames_analyzed: int
    faces_detected: int
    model_used: str
    frame_scores: List[FrameScore] = Field(default_factory=list)
    face_heatmap: Optional[HeatmapData] = None
    scene_heatmap: Optional[HeatmapData] = None
    heatmap_note: Optional[str] = None
    sources: List[SourceEvidence] = Field(default_factory=list)
    timestamp: str


class HealthResponse(BaseModel):
    status: str
    version: str
    device: str
    loaded_models: List[str]