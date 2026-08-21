import json
from datetime import UTC, datetime
from uuid import uuid4

from ..config import Settings
from ..models import (
    AnalysisRequest,
    AnalysisResponse,
    DecisionExplanation,
    Finding,
    LLMAnalysis,
    RiskLevel,
)
from ..risk_engine import calculate_risk
from .qwen import QwenService
from .rag import RAGService


class AnalysisService:
    def __init__(self, settings: Settings, rag: RAGService, qwen: QwenService) -> None:
        self.settings = settings
        self.rag = rag
        self.qwen = qwen

    async def analyze(self, request: AnalysisRequest) -> AnalysisResponse:
        overall_score, overall_level, dimensions = calculate_risk(request)
        retrieval_query = " ".join(
            [request.task, request.repository]
            + [item.path for item in request.changed_files]
        )
        evidence = await self.rag.retrieve(retrieval_query)

        changes = [
            {
                "path": item.path,
                "status": item.status,
                "additions": item.additions,
                "deletions": item.deletions,
                "diff": item.diff[: self.settings.max_diff_characters],
            }
            for item in request.changed_files
        ]
        variables = {
            "task": request.task,
            "repository": request.repository,
            "branch": request.branch,
            "changes": json.dumps(changes, ensure_ascii=False, indent=2),
            "tests": request.test_summary.model_dump_json(indent=2),
            "additional_context": request.additional_context or "None supplied.",
            "evidence": json.dumps([item.model_dump() for item in evidence], ensure_ascii=False, indent=2),
            "risk_baseline": json.dumps(
                {
                    "overall_score": overall_score,
                    "overall_level": overall_level,
                    "dimensions": [item.model_dump() for item in dimensions],
                },
                ensure_ascii=False,
                indent=2,
                default=str,
            ),
        }
        if self.settings.dashscope_api_key:
            llm_result = await self.qwen.analyze(variables)
            model_name = self.settings.qwen_chat_model
        elif self.settings.demo_mode:
            llm_result = self._demo_analysis(request, evidence, overall_score)
            model_name = "local-demo-analysis"
        else:
            raise RuntimeError("DASHSCOPE_API_KEY is not configured")

        return AnalysisResponse(
            task_id=f"CT-{uuid4().hex[:8].upper()}",
            created_at=datetime.now(UTC),
            model=model_name,
            summary=llm_result.summary,
            confidence=llm_result.confidence,
            overall_risk_score=overall_score,
            overall_risk_level=overall_level,
            risk_dimensions=dimensions,
            affected_surfaces=llm_result.affected_surfaces,
            key_changes=llm_result.key_changes,
            decisions=llm_result.decisions,
            findings=llm_result.findings,
            recommended_action=llm_result.recommended_action,
            retrieved_evidence=evidence,
            changed_file_count=len(request.changed_files),
            additions=sum(item.additions for item in request.changed_files),
            deletions=sum(item.deletions for item in request.changed_files),
        )

    @staticmethod
    def _demo_analysis(request: AnalysisRequest, evidence: list, score: int) -> LLMAnalysis:
        file_names = [item.path.split("/")[-1] for item in request.changed_files]
        surfaces: list[str] = []
        searchable = " ".join([request.task] + [item.path for item in request.changed_files]).lower()
        for keyword, label in (
            ("auth", "Authentication"),
            ("token", "Token validation"),
            ("session", "Session management"),
            ("api", "API middleware"),
            ("database", "Data layer"),
        ):
            if keyword in searchable and label not in surfaces:
                surfaces.append(label)
        if not surfaces:
            surfaces.append("Application logic")

        changes = [f"Updated {name}" for name in file_names[:4]] or ["Prepared the requested code change"]
        evidence_titles = [item.title for item in evidence[:3]]
        decisions = [
            DecisionExplanation(
                action="Centralize the affected validation logic",
                why="A single validation path reduces inconsistent behavior and makes the change easier to review.",
                impact="The affected module becomes easier to test and maintain while preserving its public contract.",
                evidence_titles=evidence_titles,
                review_required=score >= 35,
            ),
            DecisionExplanation(
                action="Add failure-state test coverage",
                why="Security-sensitive changes need observable evidence for invalid and boundary inputs.",
                impact=f"Automated checks report {request.test_summary.passed} passing and {request.test_summary.failed} failing tests.",
                evidence_titles=evidence_titles,
                review_required=request.test_summary.failed > 0,
            ),
        ]
        finding_level = RiskLevel.HIGH if score >= 70 else RiskLevel.MEDIUM if score >= 35 else RiskLevel.LOW
        findings = [
            Finding(
                title="Review the highest-risk changed path",
                severity=finding_level,
                description="The deterministic risk engine detected sensitive code paths or a non-trivial change size.",
                recommendation="Confirm the retrieved policy evidence and inspect the changed lines before approval.",
            )
        ]
        return LLMAnalysis(
            summary=f"Prepared an evidence-grounded review of {len(request.changed_files)} changed files for: {request.task}",
            confidence=78 if request.changed_files else 62,
            affected_surfaces=surfaces,
            key_changes=changes,
            decisions=decisions,
            findings=findings,
            recommended_action="Human review is recommended before merge." if score >= 35 else "A standard developer review is sufficient.",
        )
