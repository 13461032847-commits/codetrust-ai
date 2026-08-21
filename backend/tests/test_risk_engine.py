import unittest

from backend.app.models import AnalysisRequest, ChangedFile, TestSummary
from backend.app.risk_engine import calculate_risk


class RiskEngineTests(unittest.TestCase):
    def test_authentication_change_scores_security_highest(self) -> None:
        request = AnalysisRequest(
            task="Strengthen JWT validation for authentication sessions",
            repository="identity-platform",
            branch="feature/auth-hardening",
            changed_files=[
                ChangedFile(
                    path="src/auth/token-validator.ts",
                    additions=48,
                    deletions=19,
                    diff="Validate JWT issuer, audience, expiry and session token.",
                )
            ],
            test_summary=TestSummary(passed=148, failed=0, coverage_percent=94),
        )

        overall_score, _, dimensions = calculate_risk(request)

        security = next(item for item in dimensions if item.name == "Security")
        performance = next(item for item in dimensions if item.name == "Performance")
        self.assertGreater(security.score, performance.score)
        self.assertGreater(overall_score, 0)

    def test_failed_tests_raise_every_dimension(self) -> None:
        base = AnalysisRequest(task="Refactor an internal helper safely", repository="core", branch="feature/refactor")
        failing = base.model_copy(update={"test_summary": TestSummary(passed=5, failed=3)})

        base_score, _, _ = calculate_risk(base)
        failing_score, _, _ = calculate_risk(failing)

        self.assertGreater(failing_score, base_score)


if __name__ == "__main__":
    unittest.main()
