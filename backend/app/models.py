from datetime import datetime
from enum import StrEnum

from pydantic import BaseModel, Field, field_validator


class RiskLevel(StrEnum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"


class FileStatus(StrEnum):
    ADDED = "added"
    MODIFIED = "modified"
    DELETED = "deleted"
    RENAMED = "renamed"


class ChangedFile(BaseModel):
    path: str = Field(min_length=1, max_length=500)
    status: FileStatus = FileStatus.MODIFIED
    additions: int = Field(default=0, ge=0)
    deletions: int = Field(default=0, ge=0)
    diff: str = Field(default="", max_length=40_000)


class TestSummary(BaseModel):
    passed: int = Field(default=0, ge=0)
    failed: int = Field(default=0, ge=0)
    coverage_percent: float | None = Field(default=None, ge=0, le=100)


class AnalysisRequest(BaseModel):
    task: str = Field(min_length=10, max_length=4_000)
    repository: str = Field(min_length=1, max_length=200)
    branch: str = Field(min_length=1, max_length=200)
    changed_files: list[ChangedFile] = Field(default_factory=list, max_length=200)
    test_summary: TestSummary = Field(default_factory=TestSummary)
    additional_context: str = Field(default="", max_length=10_000)

    @field_validator("changed_files")
    @classmethod
    def require_unique_paths(cls, files: list[ChangedFile]) -> list[ChangedFile]:
        paths = [item.path for item in files]
        if len(paths) != len(set(paths)):
            raise ValueError("changed file paths must be unique")
        return files


class RiskDimension(BaseModel):
    name: str
    score: int = Field(ge=0, le=100)
    level: RiskLevel
    rationale: str


class EvidenceItem(BaseModel):
    title: str
    source: str
    excerpt: str


class DecisionExplanation(BaseModel):
    action: str
    why: str
    impact: str
    evidence_titles: list[str] = Field(default_factory=list)
    review_required: bool = False


class Finding(BaseModel):
    title: str
    severity: RiskLevel
    description: str
    recommendation: str


class LLMAnalysis(BaseModel):
    summary: str
    confidence: int = Field(ge=0, le=100)
    affected_surfaces: list[str] = Field(min_length=1, max_length=8)
    key_changes: list[str] = Field(min_length=1, max_length=8)
    decisions: list[DecisionExplanation] = Field(default_factory=list, max_length=8)
    findings: list[Finding] = Field(default_factory=list, max_length=10)
    recommended_action: str


class AnalysisResponse(BaseModel):
    task_id: str
    created_at: datetime
    model: str
    summary: str
    confidence: int
    overall_risk_score: int = Field(ge=0, le=100)
    overall_risk_level: RiskLevel
    risk_dimensions: list[RiskDimension]
    affected_surfaces: list[str]
    key_changes: list[str]
    decisions: list[DecisionExplanation]
    findings: list[Finding]
    recommended_action: str
    retrieved_evidence: list[EvidenceItem]
    changed_file_count: int
    additions: int
    deletions: int


class KnowledgeDocument(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=20, max_length=100_000)
    source: str = Field(default="manual", max_length=500)
    tags: list[str] = Field(default_factory=list, max_length=20)


class KnowledgeIngestRequest(BaseModel):
    documents: list[KnowledgeDocument] = Field(min_length=1, max_length=50)


class KnowledgeIngestResponse(BaseModel):
    documents_added: int
    chunks_added: int
    index_path: str


class KnowledgeUploadResponse(BaseModel):
    filename: str
    title: str
    characters_extracted: int
    chunks_added: int
    message: str


class ApprovalDecision(StrEnum):
    APPROVED = "approved"
    REJECTED = "rejected"
    CHANGES_REQUESTED = "changes_requested"


class ApprovalRequest(BaseModel):
    task_id: str = Field(min_length=1, max_length=100)
    reviewer: str = Field(min_length=1, max_length=200)
    decision: ApprovalDecision
    note: str = Field(default="", max_length=4_000)
    checklist: list[str] = Field(default_factory=list, max_length=20)


class ApprovalRecord(ApprovalRequest):
    id: int
    created_at: datetime


class HealthResponse(BaseModel):
    status: str
    qwen_configured: bool
    model: str
    embedding_model: str
