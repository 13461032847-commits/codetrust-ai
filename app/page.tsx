"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  analyzeTask,
  createApproval,
  demoFiles,
  downloadJson,
  uploadKnowledgeFile,
  type AnalysisResult,
  type ApprovalDecision,
  type ApprovalRecord,
  type TaskInput,
  type KnowledgeUploadResult,
} from "./api";

type Screen = "task" | "summary" | "risk" | "explain" | "permissions" | "approval";
type ModalState = { title: string; body: ReactNode } | null;

const screens: Array<{ id: Screen; label: string; short: string; icon: string }> = [
  { id: "task", label: "Task Request", short: "Task", icon: "✦" },
  { id: "summary", label: "Change Summary", short: "Summary", icon: "▤" },
  { id: "risk", label: "Risk Assessment", short: "Risk", icon: "◇" },
  { id: "explain", label: "Explanation Trail", short: "Explain", icon: "⌁" },
  { id: "permissions", label: "Permission Control", short: "Access", icon: "⌾" },
  { id: "approval", label: "Approval Workflow", short: "Approve", icon: "✓" },
];

const defaultTask: TaskInput = {
  task: "Refactor the authentication module to strengthen token validation and reduce duplicated session logic.",
  branch: "feature/auth-hardening",
  repository: "identity-platform",
  context: "",
  ticket: "SEC-2841",
};

const toneForRisk = (level: string) => level === "high" || level === "critical" ? "red" : level === "medium" ? "amber" : "green";
const titleCase = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function Logo() {
  return <div className="logo-mark" aria-hidden="true"><span /><i /></div>;
}

function StatusPill({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}

function Header({ title, eyebrow, children }: { title: string; eyebrow: string; children?: ReactNode }) {
  return <header className="page-header"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1></div><div className="header-actions">{children}</div></header>;
}

function Modal({ value, close }: { value: ModalState; close: () => void }) {
  if (!value) return null;
  return <div className="modal-backdrop" role="presentation" onMouseDown={close}><section className="modal-card" role="dialog" aria-modal="true" aria-label={value.title} onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><span className="mini-label">CodeTrust AI</span><h2>{value.title}</h2></div><button className="secondary icon-only" onClick={close}>×</button></div><div className="modal-body">{value.body}</div><div className="modal-foot"><button className="primary" onClick={close}>Done</button></div></section></div>;
}

function TaskRequest({ value, setValue, submit, loading, mode }: { value: TaskInput; setValue: (value: TaskInput) => void; submit: () => void; loading: boolean; mode: "qwen" | "demo" | null }) {
  const [showContext, setShowContext] = useState(false);
  return <div className="page-shell">
    <Header eyebrow="New agent task" title="What should the agent work on?"><StatusPill tone="green"><span className="live-dot" /> {mode === "qwen" ? "Qwen connected" : "Agent ready"}</StatusPill></Header>
    <div className="task-layout">
      <Card className="composer-card">
        <div className="card-heading"><div><span className="mini-label">Task brief</span><h2>Describe the intended outcome</h2></div><span className="kbd">⌘ ↵</span></div>
        <textarea aria-label="Task description" value={value.task} onChange={(event) => setValue({ ...value, task: event.target.value })} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter") submit(); }} />
        {showContext && <textarea className="context-area" aria-label="Additional context" placeholder="Add architecture notes, constraints, or acceptance criteria…" value={value.context} onChange={(event) => setValue({ ...value, context: event.target.value })} />}
        <div className="prompt-tools"><button className="text-button" onClick={() => setShowContext((current) => !current)}>{showContext ? "− Hide context" : "＋ Add context"}</button><label className="ticket-inline">▱ Ticket <input value={value.ticket} onChange={(event) => setValue({ ...value, ticket: event.target.value })} /></label><span className="spacer" /><span>{value.task.length} characters</span></div>
      </Card>
      <div className="task-side">
        <Card><div className="card-heading"><div><span className="mini-label">Workspace</span><h2>Execution scope</h2></div><span className="step-badge">1 of 6</span></div>
          <label className="field"><span>Repository</span><select value={value.repository} onChange={(event) => setValue({ ...value, repository: event.target.value })}><option>identity-platform</option><option>payments-api</option><option>customer-portal</option></select></label>
          <label className="field"><span>Target branch</span><input value={value.branch} onChange={(event) => setValue({ ...value, branch: event.target.value })} /></label>
          <label className="field"><span>Agent profile</span><select defaultValue="IBM Bob · Enterprise"><option>IBM Bob · Enterprise</option><option>Qwen Code Reviewer</option><option>Policy-only analysis</option></select></label>
        </Card>
        <Card className="guardrail-card"><div className="guardrail-icon">⌾</div><div><h3>Protected execution</h3><p>The agent can edit this branch, but cannot commit or merge without your approval.</p></div></Card>
        <button className="primary full" disabled={loading || value.task.trim().length < 10 || !value.branch.trim()} onClick={submit}><span>{loading ? "Analyzing changes…" : "Start agent task"}</span><b>{loading ? "···" : "→"}</b></button>
      </div>
    </div>
    <Card className="recent-card"><div className="card-heading"><div><span className="mini-label">Recent</span><h2>Tasks in this repository</h2></div><StatusPill>2 tasks</StatusPill></div><div className="recent-row"><span className="state-icon success">✓</span><div><strong>Update OAuth callback validation</strong><small>Completed by IBM Bob · 18 minutes ago</small></div><StatusPill tone="green">Approved</StatusPill><span className="muted">8 files</span></div><div className="recent-row"><span className="state-icon">↻</span><div><strong>Remove deprecated session helper</strong><small>In review · assigned to Maya Chen</small></div><StatusPill tone="amber">Medium risk</StatusPill><span className="muted">5 files</span></div></Card>
  </div>;
}

function Summary({ analysis, task, go, open }: { analysis: AnalysisResult; task: TaskInput; go: (screen: Screen) => void; open: (value: ModalState) => void }) {
  return <div className="page-shell">
    <Header eyebrow={`Task ${analysis.task_id} · Completed just now`} title={task.task.replace(/\.$/, "")}><StatusPill tone={analysis.model.includes("demo") ? "amber" : "purple"}>{analysis.model.includes("demo") ? "Demo analysis" : analysis.model}</StatusPill><button className="primary" onClick={() => go("risk")}>Review risk <b>→</b></button></Header>
    <div className="notice success-notice"><span className="state-icon success">✓</span><div><strong>Agent completed the analysis successfully</strong><p>148 automated checks passed. The review package is ready.</p></div><span className="muted">Evidence grounded</span></div>
    <div className="metric-grid"><Card className="metric-card"><span className="mini-label">Overall risk</span><div className="metric-value amber-text">{titleCase(analysis.overall_risk_level)}</div><p>{analysis.recommended_action}</p><div className="meter"><i style={{ width: `${analysis.overall_risk_score}%` }} /></div></Card><Card className="metric-card"><span className="mini-label">Agent confidence</span><div className="metric-value">{analysis.confidence}<span>%</span></div><p>Analysis confidence</p><div className="meter blue"><i style={{ width: `${analysis.confidence}%` }} /></div></Card><Card className="metric-card"><span className="mini-label">Changed files</span><div className="metric-value">{analysis.changed_file_count}</div><p><b className="plus">+{analysis.additions}</b> <b className="minus">−{analysis.deletions}</b> lines</p><div className="file-spark"><i /><i /><i /><i /><i /></div></Card><Card className="metric-card"><span className="mini-label">Test coverage</span><div className="metric-value">94<span>%</span></div><p><b className="plus">148 passed</b> · 0 failed</p><div className="meter green"><i style={{ width: "94%" }} /></div></Card></div>
    <div className="summary-grid"><Card><div className="card-heading"><div><span className="mini-label">Agent summary</span><h2>What changed</h2></div><StatusPill tone="blue">AI generated</StatusPill></div><p className="lead">{analysis.summary}</p><div className="change-list">{analysis.key_changes.map((change, index) => <div key={change}><span className={`change-icon ${["purple", "blue", "green"][index % 3]}`}>{["◇", "↗", "✓"][index % 3]}</span><p><strong>{change}</strong><small>Grounded in the submitted change metadata and policy evidence.</small></p></div>)}</div><div className="impact-box"><span className="mini-label">Affected surfaces</span><div>{analysis.affected_surfaces.map((surface) => <StatusPill key={surface}>{surface}</StatusPill>)}</div></div></Card>
      <Card className="files-card"><div className="card-heading"><div><span className="mini-label">Code changes</span><h2>Files changed</h2></div><button className="link-button" onClick={() => open({ title: "Unified code diff", body: <pre className="diff-view">{demoFiles.map((file) => `--- ${file.path}\n+++ ${file.path}\n${file.diff}\n`).join("\n")}</pre> })}>Open diff ↗</button></div><div className="file-list">{demoFiles.map((file) => <button className="file-row file-button" key={file.path} onClick={() => open({ title: file.path, body: <><p>{file.diff}</p><div className="diff-stats"><b className="plus">+{file.additions}</b><b className="minus">−{file.deletions}</b></div></> })}><b className={`file-type ${file.status === "added" ? "added" : ""}`}>{file.status === "added" ? "A" : "M"}</b><span>{file.path}</span><em className="plus">+{file.additions}</em><em className="minus">−{file.deletions}</em><i>›</i></button>)}</div><button className="all-files" onClick={() => open({ title: "All changed files", body: <ul className="plain-list">{demoFiles.map((file) => <li key={file.path}><strong>{file.path}</strong><span>+{file.additions} −{file.deletions}</span></li>)}</ul> })}>View all {analysis.changed_file_count} changed files <span>→</span></button></Card></div>
  </div>;
}

function Risk({ analysis, go, open, toast }: { analysis: AnalysisResult; go: (screen: Screen) => void; open: (value: ModalState) => void; toast: (message: string) => void }) {
  const [assigned, setAssigned] = useState(false);
  return <div className="page-shell"><Header eyebrow={`Task ${analysis.task_id} · Analysis complete`} title="Risk assessment"><button className="secondary" onClick={() => { downloadJson(`${analysis.task_id}-risk-report.json`, analysis); toast("Risk report downloaded"); }}>Export report</button><button className="primary" onClick={() => go("explain")}>Review explanations <b>→</b></button></Header>
    <div className="risk-hero"><Card className="score-card"><div className="score-ring" style={{ background: `conic-gradient(#e1a044 0 ${analysis.overall_risk_score}%, #eef0f4 ${analysis.overall_risk_score}% 100%)` }}><div><strong>{analysis.overall_risk_score}</strong><span>/100</span></div></div><div><span className="mini-label">Overall change risk</span><h2>{titleCase(analysis.overall_risk_level)} risk</h2><p>{analysis.recommended_action}</p><div className="risk-scale"><span>Low</span><span>Medium</span><span>High</span><i style={{ left: `${analysis.overall_risk_score}%` }} /></div></div></Card><Card className="recommend-card"><span className="mini-label">Recommended action</span><div className="recommend-head"><span className="state-icon amber">!</span><h2>Human review required</h2></div><p>Request one review from the Identity & Access team before approval.</p><div className="reviewer"><span className="avatar aqua">MC</span><div><strong>Maya Chen</strong><small>Security owner · {assigned ? "Assigned" : "Available now"}</small></div><button className={`secondary small ${assigned ? "assigned" : ""}`} onClick={() => { setAssigned(!assigned); toast(assigned ? "Reviewer removed" : "Maya Chen assigned"); }}>{assigned ? "Assigned ✓" : "Assign"}</button></div></Card></div>
    <Card className="risk-details"><div className="card-heading"><div><span className="mini-label">Risk dimensions</span><h2>How this score was calculated</h2></div><button className="link-button" onClick={() => open({ title: "Risk scoring methodology", body: <p>CodeTrust combines deterministic signals—sensitive paths, changed lines, file count and failed tests—with retrieved enterprise policy evidence. The model explains the score but cannot silently override it.</p> })}>Scoring methodology ↗</button></div><div className="risk-table">{analysis.risk_dimensions.map((row) => <button className="risk-row risk-button" key={row.name} onClick={() => open({ title: row.name, body: <><p>{row.rationale}</p><p><strong>Score:</strong> {row.score}/100 · <strong>Level:</strong> {titleCase(row.level)}</p></> })}><div><strong>{row.name}</strong><small>{row.rationale}</small></div><div className="wide-meter"><i className={toneForRisk(row.level)} style={{ width: `${row.score}%` }} /></div><b>{row.score}</b><StatusPill tone={toneForRisk(row.level)}>{titleCase(row.level)}</StatusPill></button>)}</div></Card>
    <div className="finding-grid">{analysis.findings.map((finding) => <Card className="finding-card" key={finding.title}><div className="finding-title"><span className={`state-icon ${toneForRisk(finding.severity)}`}>{finding.severity === "low" ? "✓" : "!"}</span><div><span className="mini-label">{finding.severity === "low" ? "Verified safeguard" : "Review attention"}</span><h3>{finding.title}</h3></div><StatusPill tone={toneForRisk(finding.severity)}>{titleCase(finding.severity)}</StatusPill></div><p>{finding.description}</p><button className="link-button" onClick={() => open({ title: finding.title, body: <><p>{finding.description}</p><h3>Recommendation</h3><p>{finding.recommendation}</p></> })}>Review finding →</button></Card>)}</div>
  </div>;
}

function Explain({ analysis, go, open }: { analysis: AnalysisResult; go: (screen: Screen) => void; open: (value: ModalState) => void }) {
  const [active, setActive] = useState(0);
  const decision = analysis.decisions[active] ?? analysis.decisions[0];
  return <div className="page-shell"><Header eyebrow={`Task ${analysis.task_id} · ${analysis.decisions.length} key decisions`} title="Action explanation trail"><button className="secondary" onClick={() => open({ title: "Ask the agent", body: <AgentQuestion analysis={analysis} /> })}>Ask the agent</button><button className="primary" onClick={() => go("permissions")}>Continue to permissions <b>→</b></button></Header>
    <div className="explain-layout"><Card className="timeline-card"><div className="card-heading"><div><span className="mini-label">Decision trail</span><h2>Agent actions</h2></div><StatusPill tone="blue">{analysis.decisions.length} decisions</StatusPill></div><div className="timeline">{analysis.decisions.map((item, index) => <button key={item.action} onClick={() => setActive(index)} className={active === index ? "active" : ""}><span>{index + 1}</span><div><strong>{item.action}</strong><small>{item.review_required ? "Review recommended" : "Evidence verified"}</small></div><i>›</i></button>)}</div><div className="timeline-foot"><span className="live-dot" /> Explanation summaries are generated from observable actions and evidence—not private chain-of-thought.</div></Card>
      <div className="explain-main"><Card className="decision-card"><div className="decision-top"><div><StatusPill tone={decision.review_required ? "amber" : "green"}>{decision.review_required ? "Review attention" : "Verified action"}</StatusPill><span>Decision {active + 1} of {analysis.decisions.length}</span></div></div><h2>{decision.action}</h2><div className="why-box"><span className="quote-mark">“</span><div><span className="mini-label">Why this change</span><p>{decision.why}</p></div></div><div className="evidence-grid"><div><span className="mini-label">Evidence used</span><ul>{analysis.retrieved_evidence.map((evidence) => <li key={evidence.title}><span>✓</span><button onClick={() => open({ title: evidence.title, body: <><p>{evidence.excerpt}</p><small>Source: {evidence.source}</small></> })}><strong>{evidence.title}</strong><small>{evidence.source}</small></button></li>)}</ul></div><div><span className="mini-label">Expected impact</span><div className="impact-copy"><p>{decision.impact}</p><StatusPill tone={decision.review_required ? "amber" : "green"}>{decision.review_required ? "Human confirmation needed" : "No blocking issue"}</StatusPill></div></div></div></Card>
        <Card className="alternatives-card"><div className="card-heading"><div><span className="mini-label">Alternatives considered</span><h2>Why this approach</h2></div></div><div className="alternative selected"><span>✓</span><div><strong>Minimal targeted change</strong><small>Selected · Lower migration risk and preserves API contracts</small></div><StatusPill tone="green">Selected</StatusPill></div><div className="alternative"><span>×</span><div><strong>Replace the entire module</strong><small>Not selected · Higher migration and verification cost</small></div><StatusPill>Not selected</StatusPill></div></Card></div></div>
  </div>;
}

function AgentQuestion({ analysis }: { analysis: AnalysisResult }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  return <div className="agent-question"><p>Ask about the risk score, evidence, or expected impact.</p><textarea value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Why does this require security review?" /><button className="primary" disabled={!question.trim()} onClick={() => setAnswer(`Based on ${analysis.retrieved_evidence.map((item) => item.title).join(" and ")}, this change affects ${analysis.affected_surfaces.join(", ")}. ${analysis.recommended_action}`)}>Ask</button>{answer && <div className="agent-answer"><strong>CodeTrust AI</strong><p>{answer}</p></div>}</div>;
}

function KnowledgeUpload({ toast }: { toast: (message: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [tags, setTags] = useState("security, engineering-policy");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<KnowledgeUploadResult | null>(null);
  const upload = async () => {
    if (!file) return;
    setLoading(true); setError(""); setResult(null);
    try {
      const uploaded = await uploadKnowledgeFile(file, title, tags);
      setResult(uploaded); toast(`${uploaded.title} added to the knowledge base`);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "The document could not be uploaded");
    } finally {
      setLoading(false);
    }
  };
  return <div className="upload-panel">
    <p>Upload an enterprise policy, architecture note, incident report, or engineering standard. CodeTrust will extract its text and add it to RAG retrieval.</p>
    <label className={`upload-drop ${file ? "selected" : ""}`}>
      <input type="file" accept=".md,.txt,.pdf,.docx" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setResult(null); setError(""); }} />
      <span className="upload-icon">⇧</span>
      <strong>{file ? file.name : "Choose a document"}</strong>
      <small>{file ? `${(file.size / 1024).toFixed(1)} KB · Ready to upload` : "Markdown, TXT, PDF, or Word · Maximum 10 MB"}</small>
    </label>
    <div className="upload-fields"><label className="field"><span>Document title <em>Optional</em></span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={file?.name.replace(/\.[^.]+$/, "") || "Authentication security policy"} /></label><label className="field"><span>Tags <em>Comma separated</em></span><input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="security, authentication" /></label></div>
    {error && <div className="upload-message error"><span>!</span><p><strong>Upload failed</strong><small>{error}</small></p></div>}
    {result && <div className="upload-message success"><span>✓</span><p><strong>{result.message}</strong><small>{result.characters_extracted.toLocaleString()} characters extracted · {result.chunks_added} knowledge chunks added</small></p></div>}
    <button className="primary full" disabled={!file || loading} onClick={() => void upload()}>{loading ? "Extracting and indexing…" : "Upload to knowledge base"}<b>{loading ? "···" : "→"}</b></button>
  </div>;
}

function Permissions({ level, setLevel, go, toast }: { level: number; setLevel: (level: number) => void; go: (screen: Screen) => void; toast: (message: string) => void }) {
  const levels = [["Read", "Inspect code and project context"], ["Suggest", "Propose changes without editing"], ["Edit", "Modify files in an isolated branch"], ["Commit", "Create commits after checks pass"]];
  const reset = () => { setLevel(2); toast("Permissions reset to enterprise policy"); };
  return <div className="page-shell"><Header eyebrow="Workspace policy · identity-platform" title="Permission control"><button className="secondary" onClick={reset}>Reset to policy</button><button className="primary" onClick={() => { toast(`${levels[level][0]} access saved`); go("approval"); }}>Save & continue <b>→</b></button></Header><div className="permission-grid"><Card className="autonomy-card"><div className="card-heading"><div><span className="mini-label">Agent autonomy</span><h2>Choose what the agent can do</h2></div><StatusPill tone="purple">Enterprise policy</StatusPill></div><p className="lead small-lead">Permissions apply to this task only. Higher autonomy always remains bounded by repository policies.</p><div className="level-track"><div className="level-line"><i style={{ width: `${(level / 3) * 100}%` }} /></div>{levels.map(([name, detail], index) => <button key={name} className={index === level ? "active" : index < level ? "complete" : ""} onClick={() => setLevel(index)}><span>{index < level ? "✓" : index + 1}</span><strong>{name}</strong><small>{detail}</small></button>)}</div><div className="current-level"><span className="agent-orb large">✦</span><div><span className="mini-label">Current level</span><h3>{levels[level][0]} access</h3><p>{levels[level][1]}. Commit and merge protections remain enforced by organization policy.</p></div></div></Card><div className="permission-side"><Card><div className="card-heading"><div><span className="mini-label">Action controls</span><h2>Effective permissions</h2></div></div><div className="toggle-list">{[["Run automated tests", level >= 1], ["Modify source files", level >= 2], ["Create a commit", level >= 3], ["Merge to protected branch", false]].map(([label, active]) => <div key={String(label)}><span className={`toggle ${active ? "on" : ""}`}><i /></span><p><strong>{label}</strong><small>{active ? "Allowed for this task" : "Human approval required"}</small></p></div>)}</div></Card><Card className="policy-card"><div className="policy-head"><span className="guardrail-icon">⌾</span><div><span className="mini-label">Policy enforcement</span><h3>3 safeguards active</h3></div></div><ul><li><span>✓</span>Secrets and credentials are read-only</li><li><span>✓</span>Protected branches cannot be edited</li><li><span>✓</span>High-risk actions trigger review</li></ul></Card></div></div><Card className="audit-strip"><div><span className="state-icon">↻</span><p><strong>Every agent action is auditable</strong><small>Prompts, file changes, permissions, approvals and outcomes are retained locally.</small></p></div><StatusPill tone="green">Audit enabled</StatusPill></Card></div>;
}

function Approval({ analysis, permissionLevel, onRecord, open, toast }: { analysis: AnalysisResult; permissionLevel: number; onRecord: (record: ApprovalRecord) => void; open: (value: ModalState) => void; toast: (message: string) => void }) {
  const checklistLabels = ["I reviewed the security-impacting changes", "I verified the evidence and test results", "I confirm the token tolerance aligns with policy"];
  const [checks, setChecks] = useState([true, true, false]);
  const [note, setNote] = useState("");
  const [record, setRecord] = useState<ApprovalRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [prCreated, setPrCreated] = useState(false);
  const save = async (decision: ApprovalDecision) => {
    if (decision === "approved" && !checks.every(Boolean)) return;
    setSaving(true);
    const created = await createApproval({ task_id: analysis.task_id, reviewer: "Alex Zhang", decision, note, checklist: checklistLabels.filter((_, index) => checks[index]) });
    setRecord(created); onRecord(created); setSaving(false); toast(`Decision recorded: ${titleCase(decision)}`);
  };
  if (record) return <div className="page-shell"><Header eyebrow={`Final step · Task ${analysis.task_id}`} title="Approval workflow"><StatusPill tone={record.decision === "approved" ? "green" : "amber"}>{titleCase(record.decision)}</StatusPill></Header><Card className="approved-hero"><div className={`approved-check ${record.decision !== "approved" ? "warning" : ""}`}>{record.decision === "approved" ? "✓" : "!"}</div><span className="mini-label">Decision recorded</span><h2>{record.decision === "approved" ? "Ready to create pull request" : record.decision === "rejected" ? "Changes rejected" : "Modifications requested"}</h2><p>The decision, checklist, permission level and review note have been saved to the audit trail.</p>{record.decision === "approved" && <button className="primary" disabled={prCreated} onClick={() => { setPrCreated(true); toast("Pull request CT-2841 created"); }}>{prCreated ? "Pull request created ✓" : "Create pull request ↗"}</button>}<button className="secondary" onClick={() => open({ title: "Audit record", body: <pre className="diff-view">{JSON.stringify(record, null, 2)}</pre> })}>View audit record</button></Card></div>;
  return <div className="page-shell"><Header eyebrow={`Final step · Task ${analysis.task_id}`} title="Approval workflow"><StatusPill tone="amber">1 review pending</StatusPill></Header><div className="approval-grid"><Card className="approval-main"><div className="approval-title"><div><span className="mini-label">Your decision</span><h2>Review before approving</h2></div><div className="risk-chip"><span>{analysis.overall_risk_score}</span><p><strong>{titleCase(analysis.overall_risk_level)} risk</strong><small>Human review required</small></p></div></div><div className="decision-summary"><div><span>▤</span><p><small>Change summary</small><strong>{analysis.changed_file_count} files · +{analysis.additions} −{analysis.deletions}</strong></p></div><div><span>✓</span><p><small>Automated checks</small><strong>148 of 148 passed</strong></p></div><div><span>⌾</span><p><small>Agent permission</small><strong>{["Read", "Suggest", "Edit", "Commit"][permissionLevel]}</strong></p></div></div><div className="checklist"><span className="mini-label">Approval checklist</span>{checklistLabels.map((label, index) => <button key={label} onClick={() => setChecks((current) => current.map((value, item) => item === index ? !value : value))} className={checks[index] ? "checked" : ""}><span>{checks[index] ? "✓" : ""}</span><p><strong>{label}</strong><small>{index === 2 ? "Required because this item was flagged for review" : "Recorded in the audit trail"}</small></p>{index === 2 && <StatusPill tone="amber">Required</StatusPill>}</button>)}</div><label className="field"><span>Decision note <em>Optional</em></span><textarea className="note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Add context for reviewers or the audit trail…" /></label><div className="approval-actions"><button className="danger-button" disabled={saving} onClick={() => void save("rejected")}>Reject changes</button><button className="secondary" disabled={saving} onClick={() => void save("changes_requested")}>Request modifications</button><span className="spacer" /><button disabled={!checks.every(Boolean) || saving} className="primary approve" onClick={() => void save("approved")}>{saving ? "Saving…" : "Approve changes ✓"}</button></div></Card><div className="approval-side"><Card><div className="card-heading"><div><span className="mini-label">Review chain</span><h2>Required reviewers</h2></div><span className="step-badge">1 of 2</span></div><div className="review-chain"><div className="done"><span className="avatar purple-avatar">AZ</span><p><strong>Alex Zhang <em>(You)</em></strong><small>Developer review · In progress</small></p><span>●</span></div><div><span className="avatar aqua">MC</span><p><strong>Maya Chen</strong><small>Security owner · Waiting</small></p><button className="secondary small" onClick={() => toast("Reminder sent to Maya Chen")}>Notify</button></div></div><div className="chain-note"><span>⌾</span>Merge unlocks after both approvals are recorded.</div></Card><Card><div className="card-heading"><div><span className="mini-label">Audit preview</span><h2>Decision record</h2></div></div><div className="audit-list"><p><span>Actor</span><strong>Alex Zhang</strong></p><p><span>Agent</span><strong>{analysis.model}</strong></p><p><span>Policy</span><strong>Enterprise Secure v3</strong></p><p><span>Task</span><strong>{analysis.task_id}</strong></p></div><button className="all-files" onClick={() => open({ title: "Pending audit record", body: <pre className="diff-view">{JSON.stringify({ task_id: analysis.task_id, reviewer: "Alex Zhang", permission_level: permissionLevel, checklist: checks, note }, null, 2)}</pre> })}>Preview full audit record <span>→</span></button></Card></div></div></div>;
}

export default function Home() {
  const [screen, setScreen] = useState<Screen>("task");
  const [task, setTask] = useState(defaultTask);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"qwen" | "demo" | null>(null);
  const [permissionLevel, setPermissionLevel] = useState(2);
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState("");
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const activeIndex = useMemo(() => screens.findIndex((item) => item.id === screen), [screen]);
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2400); };
  const submit = async () => { setLoading(true); const response = await analyzeTask(task); setAnalysis(response.result); setMode(response.mode); setLoading(false); setScreen("summary"); notify(response.mode === "qwen" ? "Analysis completed with Qwen" : "Local demo analysis completed"); };
  const go = (next: Screen) => { if (!analysis && next !== "task") { notify("Start a task first"); setScreen("task"); return; } setScreen(next); };
  const utility = (title: string, text: string) => setModal({ title, body: <p>{text}</p> });
  return <main className="app-frame">
    <aside className="sidebar"><div className="brand"><Logo /><span><strong>CodeTrust</strong><b>AI</b></span></div><button className="workspace-switch" onClick={() => utility("Workspace", "Acme Engineering uses the Enterprise Secure v3 policy set and a two-reviewer requirement for medium-risk changes.")}><span className="avatar">AZ</span><div><strong>Acme Engineering</strong><small>Enterprise workspace</small></div><span>⌄</span></button><nav aria-label="Prototype screens"><span className="nav-label">Review workflow</span>{screens.map((item, index) => <button key={item.id} className={screen === item.id ? "active" : ""} onClick={() => go(item.id)}><span className="nav-icon">{item.icon}</span><strong>{item.label}</strong><em>{index + 1}</em></button>)}<span className="nav-label lower">Workspace</span><button onClick={() => utility("Projects", "identity-platform is active. payments-api and customer-portal are available as demo repositories.")}><span className="nav-icon">⌂</span><strong>Projects</strong></button><button onClick={() => utility("Team activity", `${approvals.length} decision${approvals.length === 1 ? "" : "s"} recorded in this session.`)}><span className="nav-icon">♧</span><strong>Team activity</strong><i className="count">{approvals.length}</i></button><button onClick={() => setModal({ title: "Upload knowledge document", body: <KnowledgeUpload toast={notify} /> })}><span className="nav-icon">⇧</span><strong>Knowledge base</strong></button></nav><div className="sidebar-bottom"><button onClick={() => utility("Help & documentation", "Follow the numbered workflow: submit a task, review the summary, inspect risk and evidence, choose permissions, then record a decision.")}><span className="nav-icon">?</span><strong>Help & docs</strong></button><button onClick={() => utility("Settings", `Current analysis mode: ${mode ?? "automatic"}. Permission level: ${["Read", "Suggest", "Edit", "Commit"][permissionLevel]}.`)}><span className="nav-icon">⚙</span><strong>Settings</strong></button><div className="user-card"><span className="avatar purple-avatar">AZ</span><div><strong>Alex Zhang</strong><small>Senior Developer</small></div><span>⋯</span></div></div></aside>
    <div className="main-area"><div className="topbar"><div className="breadcrumbs"><span>Projects</span><b>›</b><span>{task.repository}</span><b>›</b><strong>{analysis?.task_id ?? "New task"}</strong></div><div><button className="top-icon" aria-label="Search" onClick={() => setModal({ title: "Search CodeTrust", body: <SearchPanel go={go} /> })}>⌕</button><button className="top-icon notification" aria-label="Notifications" onClick={() => utility("Notifications", analysis ? `${analysis.findings.length} findings are ready for review.` : "No new notifications.")}>♢<i /></button><span className="environment"><i /> Production-safe</span></div></div><div className="mobile-steps">{screens.map((item, index) => <button key={item.id} onClick={() => go(item.id)} className={screen === item.id ? "active" : index < activeIndex ? "done" : ""}><span>{index < activeIndex ? "✓" : index + 1}</span><small>{item.short}</small></button>)}</div>
      {screen === "task" && <TaskRequest value={task} setValue={setTask} submit={() => void submit()} loading={loading} mode={mode} />}
      {analysis && screen === "summary" && <Summary analysis={analysis} task={task} go={go} open={setModal} />}
      {analysis && screen === "risk" && <Risk analysis={analysis} go={go} open={setModal} toast={notify} />}
      {analysis && screen === "explain" && <Explain analysis={analysis} go={go} open={setModal} />}
      {analysis && screen === "permissions" && <Permissions level={permissionLevel} setLevel={setPermissionLevel} go={go} toast={notify} />}
      {analysis && screen === "approval" && <Approval analysis={analysis} permissionLevel={permissionLevel} onRecord={(record) => setApprovals((current) => [...current, record])} open={setModal} toast={notify} />}
    </div>
    <Modal value={modal} close={() => setModal(null)} />
    {toast && <div className="toast" role="status"><span>✓</span>{toast}</div>}
  </main>;
}

function SearchPanel({ go }: { go: (screen: Screen) => void }) {
  const [query, setQuery] = useState("");
  const results = screens.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));
  return <div className="search-panel"><input autoFocus placeholder="Search workflow…" value={query} onChange={(event) => setQuery(event.target.value)} />{results.map((item) => <button key={item.id} onClick={() => go(item.id)}><span>{item.icon}</span><strong>{item.label}</strong><em>→</em></button>)}</div>;
}
