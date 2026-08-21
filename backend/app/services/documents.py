from io import BytesIO
from pathlib import Path

from docx import Document as WordDocument
from fastapi import HTTPException, UploadFile, status
from pypdf import PdfReader

from ..models import KnowledgeDocument


SUPPORTED_EXTENSIONS = {".md", ".txt", ".pdf", ".docx"}


async def extract_knowledge_document(
    upload: UploadFile,
    max_bytes: int,
    title: str = "",
    tags: list[str] | None = None,
) -> KnowledgeDocument:
    filename = Path(upload.filename or "uploaded-document").name
    extension = Path(filename).suffix.lower()
    if extension not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Supported document types are .md, .txt, .pdf, and .docx",
        )

    data = await upload.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"The document exceeds the {max_bytes // (1024 * 1024)} MB upload limit",
        )
    if not data:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="The uploaded document is empty")

    try:
        content = _extract_text(data, extension)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The document could not be read. Confirm that it is not encrypted or corrupted.",
        ) from exc

    content = content.strip()
    if len(content) < 20:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="The document does not contain enough extractable text",
        )

    document_title = title.strip() or Path(filename).stem.replace("-", " ").replace("_", " ").title()
    return KnowledgeDocument(
        title=document_title,
        content=content[:100_000],
        source=filename,
        tags=(tags or [])[:20],
    )


def _extract_text(data: bytes, extension: str) -> str:
    if extension in {".md", ".txt"}:
        try:
            return data.decode("utf-8-sig")
        except UnicodeDecodeError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Text and Markdown documents must use UTF-8 encoding",
            ) from exc
    if extension == ".pdf":
        reader = PdfReader(BytesIO(data))
        if reader.is_encrypted:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Encrypted PDFs are not supported")
        return "\n\n".join(page.extract_text() or "" for page in reader.pages)

    document = WordDocument(BytesIO(data))
    paragraphs = [paragraph.text for paragraph in document.paragraphs if paragraph.text.strip()]
    table_cells = [cell.text for table in document.tables for row in table.rows for cell in row.cells if cell.text.strip()]
    return "\n".join(paragraphs + table_cells)
