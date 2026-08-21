export type RiskLevel = "low" | "medium" | "high" | "critical";
export type ApprovalDecision = "approved" | "rejected" | "changes_requested";

export type ChangedFile = {
  path: string;
  status: "added" | "modified" | "deleted" | "renamed";
  additions: number;
  deletions: number;
  diff: string;
};

export type AnalysisResult = {
  task_id: string;
  created_at: string;
  model: string;
  summary: string;
  confidence: number;
  overall_risk_score: number;
  overall_risk_level: RiskLevel;
  risk_dimensions: Array<{ name: string; score: number; level: RiskLevel; rationale: string }>;
  affected_surfaces: string[];
  key_changes: string[];
  decisions: Array<{ action: string; why: string; impact: string; evidence_titles: string[]; review_required: boolean }>;
  findings: Array<{ title: string; severity: RiskLevel; description: string; recommendation: string }>;
  recommended_action: string;
  retrieved_evidence: Array<{ title: string; source: string; excerpt: string }>;
  changed_file_count: number;
  additions: number;
  deletions: number;
};

export type ApprovalRecord = {
  id: number;
  task_id: string;
  reviewer: string;
  decision: ApprovalDecision;
  note: string;
  checklist: string[];
  created_at: string;
};

export type TaskInput = {
  task: string;
  branch: string;
  repository: string;
  context: string;
  ticket: string;
};

export type KnowledgeUploadResult = {
  filename: string;
  title: string;
  characters_extracted: number;
  chunks_added: number;
  message: string;
};

const API_BASE_URL = process.env.NEXT_PUBLIC_CODETRUST_API_URL ?? "http://localhost:8000/api/v1";

export const demoFiles: ChangedFile[] = [
  { path: "src/auth/token-validator.ts", status: "modified", additions: 48, deletions: 19, diff: "Centralize JWT issuer, audience, expiry and signature validation." },
  { path: "src/auth/session-service.ts", status: "modified", additions: 31, deletions: 24, diff: "Consolidate duplicated session validation branches." },
  { path: "src/auth/__tests__/token-validator.test.ts", status: "added", additions: 86, deletions: 0, diff: "Add expired, malformed, invalid-audience and clock-skew test cases." },
  { path: "src/api/middleware/auth.ts", status: "modified", additions: 12, deletions: 8, diff: "Use the shared token validation result in API middleware." },
];

function demoAnalysis(input: TaskInput): AnalysisResult {
  const authTask = /auth|token|session|oauth|password|security/i.test(input.task);
  const score = authTask ? 58 : 31;
  return {
    task_id: `CT-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
    created_at: new Date().toISOString(),
    model: "local-demo-analysis",
    summary: `Prepared an evidence-grounded review for “${input.task}”. The proposed changes centralize validation behavior, reduce duplicated logic, and extend failure-state test coverage.`,
    confidence: 82,
    overall_risk_score: score,
    overall_risk_level: score >= 35 ? "medium" : "low",
    risk_dimensions: [
      { name: "Security", score: authTask ? 68 : 24, level: authTask ? "medium" : "low", rationale: authTask ? "Authentication or token validation code is affected." : "No strong security-sensitive path was detected." },
      { name: "Breaking change", score: 42, level: "medium", rationale: "API middleware is affected, but the public payload shape remains unchanged." },
      { name: "Data integrity", score: 21, level: "low", rationale: "No schema, migration, or persistent data changes were detected." },
      { name: "Performance", score: 14, level: "low", rationale: "The change adds no database queries or expensive processing paths." },
    ],
    affected_surfaces: authTask ? ["Authentication", "API middleware", "Session management"] : ["Application logic", "Automated tests"],
    key_changes: ["Centralized token validation", "Reduced duplicated session branches", "Added failure-state tests"],
    decisions: [
      { action: "Centralize token validation", why: "Validation rules were distributed across multiple middleware paths, creating inconsistent failure handling.", impact: "One auditable validation path with no public API change.", evidence_titles: ["Enterprise Secure Coding Policy SEC-104", "AI-Generated Change Review Policy"], review_required: true },
      { action: "Increase clock-skew coverage", why: "Boundary tests are needed to verify expiry behavior during small service time differences.", impact: "Adds explicit tests around the approved 60-second maximum tolerance.", evidence_titles: ["Enterprise Secure Coding Policy SEC-104"], review_required: true },
      { action: "Consolidate session logic", why: "Repeated branches increased maintenance cost and review uncertainty.", impact: "Removes duplicate paths while preserving the session payload contract.", evidence_titles: ["AI-Generated Change Review Policy"], review_required: false },
      { action: "Add failure-state tests", why: "Security-sensitive changes require observable automated evidence.", impact: "Covers malformed, expired, and invalid-audience tokens.", evidence_titles: ["Enterprise Secure Coding Policy SEC-104"], review_required: false },
    ],
    findings: [
      { title: "Token expiry tolerance requires confirmation", severity: "medium", description: "The change exercises a 60-second clock-skew boundary in token expiry checks.", recommendation: "Confirm that the configured value does not exceed SEC-104 before approval." },
      { title: "Public API remains compatible", severity: "low", description: "Request and response payloads are unchanged across the affected middleware path.", recommendation: "Retain the contract tests in the pull request." },
    ],
    recommended_action: score >= 35 ? "Request one Identity & Access reviewer before merge." : "A standard developer review is sufficient.",
    retrieved_evidence: [
      { title: "Enterprise Secure Coding Policy SEC-104", source: "security-policy.md", excerpt: "Changes to authentication, authorization, session management, OAuth callbacks, password handling, or JWT validation require a designated security-owner review before merge." },
      { title: "AI-Generated Change Review Policy", source: "review-policy.md", excerpt: "Medium-risk changes require a developer plus the owner of the affected domain. Explanations must be grounded in observable diffs and approved enterprise documents." },
    ],
    changed_file_count: demoFiles.length,
    additions: demoFiles.reduce((sum, file) => sum + file.additions, 0),
    deletions: demoFiles.reduce((sum, file) => sum + file.deletions, 0),
  };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, init);
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { detail?: string } | null;
    throw new Error(body?.detail ?? `Request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export async function analyzeTask(input: TaskInput): Promise<{ result: AnalysisResult; mode: "qwen" | "demo" }> {
  try {
    const result = await request<AnalysisResult>("/analysis", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        task: input.task,
        repository: input.repository,
        branch: input.branch,
        changed_files: demoFiles,
        test_summary: { passed: 148, failed: 0, coverage_percent: 94 },
        additional_context: [input.context, input.ticket ? `Ticket: ${input.ticket}` : "", "Protected branch policy is enabled."].filter(Boolean).join("\n"),
      }),
    });
    return { result, mode: result.model === "local-demo-analysis" ? "demo" : "qwen" };
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 650));
    return { result: demoAnalysis(input), mode: "demo" };
  }
}

const approvalKey = (taskId: string) => `codetrust-approvals-${taskId}`;

export async function createApproval(record: Omit<ApprovalRecord, "id" | "created_at">): Promise<ApprovalRecord> {
  try {
    return await request<ApprovalRecord>("/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(record),
    });
  } catch {
    const created: ApprovalRecord = { ...record, id: Date.now(), created_at: new Date().toISOString() };
    if (typeof window !== "undefined") {
      const existing = JSON.parse(localStorage.getItem(approvalKey(record.task_id)) ?? "[]") as ApprovalRecord[];
      localStorage.setItem(approvalKey(record.task_id), JSON.stringify([...existing, created]));
    }
    return created;
  }
}

export async function listApprovals(taskId: string): Promise<ApprovalRecord[]> {
  try {
    return await request<ApprovalRecord[]>(`/approvals/${encodeURIComponent(taskId)}`);
  } catch {
    if (typeof window === "undefined") return [];
    return JSON.parse(localStorage.getItem(approvalKey(taskId)) ?? "[]") as ApprovalRecord[];
  }
}

export async function uploadKnowledgeFile(file: File, title: string, tags: string): Promise<KnowledgeUploadResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("title", title);
  form.append("tags", tags);
  return request<KnowledgeUploadResult>("/knowledge/upload", { method: "POST", body: form });
}

export function downloadJson(filename: string, value: unknown): void {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
