import asyncio
import logging

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .models import (
    AnalysisRequest,
    AnalysisResponse,
    ApprovalRecord,
    ApprovalRequest,
    HealthResponse,
    KnowledgeIngestRequest,
    KnowledgeIngestResponse,
    KnowledgeUploadResponse,
)
from .services.analyzer import AnalysisService
from .services.audit import AuditRepository
from .services.documents import extract_knowledge_document
from .services.qwen import QwenService
from .services.rag import RAGService


logger = logging.getLogger(__name__)
settings = get_settings()
rag_service = RAGService(settings)
qwen_service = QwenService(settings)
analysis_service = AnalysisService(settings, rag_service, qwen_service)
audit_repository = AuditRepository(settings)

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Risk-aware review API powered by Qwen, LangChain, and RAG.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.get(f"{settings.api_prefix}/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(
        status="ok",
        qwen_configured=bool(settings.dashscope_api_key),
        model=settings.qwen_chat_model,
        embedding_model=settings.qwen_embedding_model,
    )


@app.post(f"{settings.api_prefix}/analysis", response_model=AnalysisResponse)
async def analyze_change(request: AnalysisRequest) -> AnalysisResponse:
    try:
        return await analysis_service.analyze(request)
    except (RuntimeError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("Qwen analysis failed")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The Qwen analysis service could not complete the request",
        ) from exc


@app.post(f"{settings.api_prefix}/knowledge/ingest", response_model=KnowledgeIngestResponse)
async def ingest_knowledge(request: KnowledgeIngestRequest) -> KnowledgeIngestResponse:
    chunks = await rag_service.ingest(request.documents)
    return KnowledgeIngestResponse(
        documents_added=len(request.documents),
        chunks_added=chunks,
        index_path=str(settings.vector_store_dir),
    )


@app.post(f"{settings.api_prefix}/knowledge/upload", response_model=KnowledgeUploadResponse)
async def upload_knowledge(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    tags: str = Form(default=""),
) -> KnowledgeUploadResponse:
    tag_list = [tag.strip() for tag in tags.split(",") if tag.strip()]
    document = await extract_knowledge_document(file, settings.max_upload_bytes, title, tag_list)
    chunks = await rag_service.ingest([document])
    return KnowledgeUploadResponse(
        filename=document.source,
        title=document.title,
        characters_extracted=len(document.content),
        chunks_added=chunks,
        message="Document added to the CodeTrust knowledge base",
    )


@app.post(f"{settings.api_prefix}/approvals", response_model=ApprovalRecord, status_code=201)
async def create_approval(request: ApprovalRequest) -> ApprovalRecord:
    return await asyncio.to_thread(audit_repository.create, request)


@app.get(f"{settings.api_prefix}/approvals/{{task_id}}", response_model=list[ApprovalRecord])
async def list_approvals(task_id: str) -> list[ApprovalRecord]:
    return await asyncio.to_thread(audit_repository.list_for_task, task_id)
