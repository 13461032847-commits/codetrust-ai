# AI-Generated Change Review Policy

## Risk-calibrated review

Low-risk changes may be reviewed by one developer. Medium-risk changes require a developer plus the owner of the affected domain. High or critical changes require security review and must not be automatically merged.

Risk assessment should consider security exposure, public API compatibility, data integrity, performance impact, test failures, changed-file count, and total changed lines.

## Explanation standard

Every material AI action should include: what changed, why the action supports the task, evidence used, expected impact, uncertainty, and whether a human decision is required. Explanations must be grounded in observable diffs and approved enterprise documents.

## Approval checklist

Reviewers confirm that they inspected security-sensitive changes, checked automated evidence, resolved required findings, and recorded a decision note for exceptions.
