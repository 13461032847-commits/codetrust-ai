import asyncio
import re

from langchain_community.vectorstores import FAISS
from langchain_core.documents import Document
from langchain_openai import OpenAIEmbeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter

from ..config import Settings
from ..models import EvidenceItem, KnowledgeDocument


class RAGService:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings
        self._vector_store: FAISS | None = None
        self._lock = asyncio.Lock()

    def _embeddings(self) -> OpenAIEmbeddings:
        if not self.settings.dashscope_api_key:
            raise RuntimeError("DASHSCOPE_API_KEY is not configured")
        return OpenAIEmbeddings(
            api_key=self.settings.dashscope_api_key,
            base_url=self.settings.dashscope_base_url,
            model=self.settings.qwen_embedding_model,
            dimensions=self.settings.qwen_embedding_dimensions,
            check_embedding_ctx_length=False,
        )

    async def ensure_ready(self) -> None:
        if self._vector_store is not None:
            return
        async with self._lock:
            if self._vector_store is not None:
                return
            index_file = self.settings.vector_store_dir / "index.faiss"
            if index_file.exists():
                self._vector_store = await asyncio.to_thread(
                    FAISS.load_local,
                    str(self.settings.vector_store_dir),
                    self._embeddings(),
                    allow_dangerous_deserialization=True,
                )
                return
            seed_documents = self._load_seed_documents()
            if not seed_documents:
                raise RuntimeError("No knowledge documents are available for initial indexing")
            chunks = self._split_documents(seed_documents)
            self._vector_store = await asyncio.to_thread(FAISS.from_documents, chunks, self._embeddings())
            self.settings.vector_store_dir.mkdir(parents=True, exist_ok=True)
            await asyncio.to_thread(self._vector_store.save_local, str(self.settings.vector_store_dir))

    def _load_seed_documents(self) -> list[KnowledgeDocument]:
        documents: list[KnowledgeDocument] = []
        for path in sorted(self.settings.knowledge_dir.glob("**/*.md")):
            documents.append(
                KnowledgeDocument(
                    title=path.stem.replace("-", " ").title(),
                    content=path.read_text(encoding="utf-8"),
                    source=str(path.relative_to(self.settings.knowledge_dir)),
                    tags=["seed", "enterprise-policy"],
                )
            )
        return documents

    @staticmethod
    def _split_documents(documents: list[KnowledgeDocument]) -> list[Document]:
        splitter = RecursiveCharacterTextSplitter(chunk_size=900, chunk_overlap=140)
        langchain_documents = [
            Document(
                page_content=document.content,
                metadata={"title": document.title, "source": document.source, "tags": document.tags},
            )
            for document in documents
        ]
        return splitter.split_documents(langchain_documents)

    async def ingest(self, documents: list[KnowledgeDocument]) -> int:
        if not self.settings.dashscope_api_key:
            return await asyncio.to_thread(self._ingest_local, documents)
        chunks = self._split_documents(documents)
        async with self._lock:
            if self._vector_store is None:
                self._vector_store = await asyncio.to_thread(FAISS.from_documents, chunks, self._embeddings())
            else:
                await asyncio.to_thread(self._vector_store.add_documents, chunks)
            self.settings.vector_store_dir.mkdir(parents=True, exist_ok=True)
            await asyncio.to_thread(self._vector_store.save_local, str(self.settings.vector_store_dir))
        return len(chunks)

    def _ingest_local(self, documents: list[KnowledgeDocument]) -> int:
        upload_dir = self.settings.knowledge_dir / "uploads"
        upload_dir.mkdir(parents=True, exist_ok=True)
        for index, document in enumerate(documents, start=1):
            slug = re.sub(r"[^a-z0-9]+", "-", document.title.lower()).strip("-") or f"document-{index}"
            path = upload_dir / f"{slug}.md"
            suffix = 2
            while path.exists():
                path = upload_dir / f"{slug}-{suffix}.md"
                suffix += 1
            metadata = f"# {document.title}\n\nSource: {document.source}\nTags: {', '.join(document.tags)}\n\n"
            path.write_text(metadata + document.content, encoding="utf-8")
        return len(documents)

    async def retrieve(self, query: str) -> list[EvidenceItem]:
        if not self.settings.dashscope_api_key:
            return self.retrieve_local(query)
        await self.ensure_ready()
        assert self._vector_store is not None
        documents = await asyncio.to_thread(
            self._vector_store.similarity_search,
            query,
            self.settings.retrieval_k,
        )
        return [
            EvidenceItem(
                title=str(document.metadata.get("title", "Untitled evidence")),
                source=str(document.metadata.get("source", "unknown")),
                excerpt=document.page_content[:600],
            )
            for document in documents
        ]

    def retrieve_local(self, query: str) -> list[EvidenceItem]:
        terms = {term.lower() for term in query.replace("/", " ").replace("-", " ").split() if len(term) > 3}
        ranked: list[tuple[int, KnowledgeDocument]] = []
        for document in self._load_seed_documents():
            searchable = f"{document.title} {document.content}".lower()
            score = sum(1 for term in terms if term in searchable)
            ranked.append((score, document))
        ranked.sort(key=lambda item: item[0], reverse=True)
        return [
            EvidenceItem(title=document.title, source=document.source, excerpt=document.content[:600])
            for _, document in ranked[: self.settings.retrieval_k]
        ]

    @property
    def loaded(self) -> bool:
        return self._vector_store is not None
