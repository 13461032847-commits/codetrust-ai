import unittest
from io import BytesIO

from docx import Document
from fastapi import UploadFile

from backend.app.services.documents import extract_knowledge_document


class DocumentExtractionTests(unittest.IsolatedAsyncioTestCase):
    async def test_extracts_markdown_document(self) -> None:
        upload = UploadFile(
            filename="security-policy.md",
            file=BytesIO(b"# Security policy\n\nAuthentication changes require owner review before merge."),
        )

        document = await extract_knowledge_document(upload, 1_000_000, tags=["security"])

        self.assertEqual(document.title, "Security Policy")
        self.assertIn("Authentication changes", document.content)
        self.assertEqual(document.tags, ["security"])

    async def test_extracts_word_document(self) -> None:
        source = Document()
        source.add_heading("Architecture standard", level=1)
        source.add_paragraph("Services must retain an auditable approval record for every agent change.")
        buffer = BytesIO()
        source.save(buffer)
        upload = UploadFile(filename="architecture.docx", file=BytesIO(buffer.getvalue()))

        document = await extract_knowledge_document(upload, 1_000_000)

        self.assertIn("auditable approval record", document.content)


if __name__ == "__main__":
    unittest.main()
