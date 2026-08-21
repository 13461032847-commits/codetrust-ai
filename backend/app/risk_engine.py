from dataclasses import dataclass

from .models import AnalysisRequest, RiskDimension, RiskLevel


@dataclass(frozen=True)
class RiskSignal:
    keywords: tuple[str, ...]
    base_score: int
    rationale: str


RISK_SIGNALS = {
    "Security": RiskSignal(
        ("auth", "token", "jwt", "password", "secret", "permission", "oauth", "session"),
        18,
        "Authentication, authorization, or secret-handling code is affected.",
    ),
    "Breaking change": RiskSignal(
        ("api", "schema", "contract", "public", "migration", "route", "interface"),
        12,
        "Public interfaces, schemas, or integration contracts may be affected.",
    ),
    "Data integrity": RiskSignal(
        ("database", "migration", "transaction", "delete", "update", "persist", "model"),
        10,
        "Persistent data paths or transactional behavior may be affected.",
    ),
    "Performance": RiskSignal(
        ("cache", "loop", "query", "async", "batch", "latency", "performance"),
        8,
        "Execution cost, query behavior, or latency-sensitive paths may be affected.",
    ),
}


def level_for_score(score: int) -> RiskLevel:
    if score >= 85:
        return RiskLevel.CRITICAL
    if score >= 70:
        return RiskLevel.HIGH
    if score >= 35:
        return RiskLevel.MEDIUM
    return RiskLevel.LOW


def calculate_risk(request: AnalysisRequest) -> tuple[int, RiskLevel, list[RiskDimension]]:
    searchable = "\n".join(
        [request.task, request.additional_context]
        + [f"{item.path}\n{item.diff}" for item in request.changed_files]
    ).lower()
    changed_lines = sum(item.additions + item.deletions for item in request.changed_files)
    size_score = min(25, changed_lines // 40)
    file_score = min(15, len(request.changed_files) * 2)
    failed_test_score = min(25, request.test_summary.failed * 8)

    dimensions: list[RiskDimension] = []
    for name, signal in RISK_SIGNALS.items():
        matches = sum(1 for keyword in signal.keywords if keyword in searchable)
        score = min(100, signal.base_score + matches * 9 + size_score + file_score + failed_test_score)
        dimensions.append(
            RiskDimension(
                name=name,
                score=score,
                level=level_for_score(score),
                rationale=signal.rationale if matches else "No strong risk signal was detected in this dimension.",
            )
        )

    weights = {"Security": 0.4, "Breaking change": 0.25, "Data integrity": 0.2, "Performance": 0.15}
    overall = round(sum(item.score * weights[item.name] for item in dimensions))
    return overall, level_for_score(overall), dimensions
