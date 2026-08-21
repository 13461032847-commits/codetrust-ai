# CodeTrust AI

CodeTrust AI is a risk-aware human–AI collaboration interface for reviewing code changes produced by coding agents. The frontend presents a six-step enterprise review workflow; the Python backend uses Qwen, LangChain, and retrieval-augmented generation (RAG) to produce evidence-grounded change summaries, risk explanations, and approval recommendations.

## Architecture

```text
Frontend (React / vinext)
        |
        | POST /api/v1/analysis
        v
FastAPI backend
        |
        +-- deterministic risk engine
        +-- LangChain analysis chain
        +-- Qwen chat model (qwen-plus)
        +-- Qwen embeddings (text-embedding-v4)
        +-- FAISS enterprise knowledge index
        +-- SQLite approval audit trail
```

The deterministic engine calculates a baseline from changed files, diff size, sensitive paths, and test failures. RAG retrieves relevant enterprise policies. Qwen then produces structured, auditable explanations grounded in those inputs.

## Backend setup

Python 3.11 or newer is supported. The dependency versions also support Python 3.14.

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Add your Alibaba Cloud Model Studio API key to `backend/.env`:

```dotenv
DASHSCOPE_API_KEY=sk-your-model-studio-api-key
```

The key is optional for local demonstration. With `DEMO_MODE=true` (the default), analysis, policy retrieval, knowledge uploads, and approval records work locally without calling Qwen. Add the key when you want Qwen chat, Qwen embeddings, and FAISS semantic retrieval.

Then start the API:

```bash
python -m uvicorn app.main:app --reload --port 8000
```

API documentation is available at `http://localhost:8000/docs`. The health endpoint is `http://localhost:8000/api/v1/health`.

## Frontend setup

```bash
npm install
npm run dev
```

The frontend calls `http://localhost:8000/api/v1` by default. Override it when necessary:

```dotenv
NEXT_PUBLIC_CODETRUST_API_URL=http://localhost:8000/api/v1
```

## API surfaces

- `POST /api/v1/analysis` — retrieve evidence and analyze code-change risk with Qwen.
- `POST /api/v1/knowledge/ingest` — add enterprise documents to the FAISS index.
- `POST /api/v1/knowledge/upload` — upload and extract Markdown, TXT, PDF, or Word documents (10 MB maximum).
- `POST /api/v1/approvals` — record an approval, rejection, or change request.
- `GET /api/v1/approvals/{task_id}` — read the approval audit trail.
- `GET /api/v1/health` — check service and model configuration.

With Qwen configured, the first analysis request embeds the Markdown files in `backend/knowledge/` and creates a local FAISS index under `backend/data/`. In demo mode, policy retrieval uses a local keyword ranker and ingested documents are stored under `backend/knowledge/uploads/`. Add organization-specific policies, architecture notes, incident reports, and engineering standards through the ingestion endpoint.

In the web interface, select **Knowledge base** in the left sidebar, choose a `.md`, `.txt`, `.pdf`, or `.docx` file, optionally add a title and tags, then select **Upload to knowledge base**. Scanned PDFs without embedded text require OCR before upload.

## Example analysis request

```bash
curl http://localhost:8000/api/v1/analysis \
  -H 'Content-Type: application/json' \
  -d '{
    "task": "Strengthen JWT validation and consolidate session logic",
    "repository": "identity-platform",
    "branch": "feature/auth-hardening",
    "changed_files": [{
      "path": "src/auth/token-validator.ts",
      "status": "modified",
      "additions": 48,
      "deletions": 19,
      "diff": "Validate issuer, audience, signature and expiry."
    }],
    "test_summary": {"passed": 148, "failed": 0, "coverage_percent": 94}
  }'
```

## Validation

```bash
python -m unittest discover -s backend/tests
npm run build
```

Do not commit `backend/.env`, the FAISS index, SQLite data, or API keys.
