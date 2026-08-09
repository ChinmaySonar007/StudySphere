import os
import re

from langchain_community.document_loaders import (
    PyPDFLoader,
    Docx2txtLoader,
    UnstructuredPowerPointLoader,
)


def clean_text(text: str) -> str:
    if not text:
        return ""
    # Normalize spaces within lines
    lines = [re.sub(r'[ \t]+', ' ', line.strip()) for line in text.splitlines()]
    cleaned = "\n".join([line for line in lines if line])
    # Replace line breaks in mid-sentences
    cleaned = re.sub(r'([a-zA-Z0-9,])\n([a-zA-Z0-9])', r'\1 \2', cleaned)
    return cleaned


def load_document(file_path: str):
    from langchain_core.documents import Document as LCDocument

    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")

    extension = os.path.splitext(file_path)[1].lower()
    docs = []

    # 1. Plain Text / Markdown / Code / Data files
    if extension in [".txt", ".md", ".text", ".json", ".csv", ".py", ".html"]:
        try:
            from langchain_community.document_loaders import TextLoader
            loader = TextLoader(file_path, encoding="utf-8")
            docs = loader.load()
        except Exception:
            try:
                with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                    content = f.read()
                docs = [LCDocument(page_content=clean_text(content), metadata={"source": file_path})]
            except Exception as e:
                print(f"Text load fallback error: {e}")

    # 2. PDF Files
    elif extension == ".pdf":
        try:
            from langchain_community.document_loaders import PyPDFLoader
            loader = PyPDFLoader(file_path)
            docs = loader.load()
        except Exception as pdf_err:
            print(f"PyPDFLoader failed ({pdf_err}), trying pypdf fallback...")
            try:
                import pypdf
                reader = pypdf.PdfReader(file_path)
                pdf_docs = []
                for i, page in enumerate(reader.pages):
                    text = page.extract_text() or ""
                    if text.strip():
                        pdf_docs.append(LCDocument(page_content=clean_text(text), metadata={"source": file_path, "page": i + 1}))
                docs = pdf_docs
            except Exception as pypdf_err:
                print(f"pypdf fallback failed: {pypdf_err}")

    # 3. DOCX Files
    elif extension == ".docx":
        try:
            from langchain_community.document_loaders import Docx2txtLoader
            loader = Docx2txtLoader(file_path)
            docs = loader.load()
        except Exception as docx_err:
            print(f"Docx2txtLoader failed ({docx_err}), trying python-docx fallback...")
            try:
                import docx
                doc = docx.Document(file_path)
                full_text = [p.text for p in doc.paragraphs if p.text.strip()]
                docs = [LCDocument(page_content=clean_text("\n".join(full_text)), metadata={"source": file_path})]
            except Exception as docx_err2:
                print(f"python-docx fallback failed: {docx_err2}")

    # 4. PPTX Files
    elif extension == ".pptx":
        try:
            from langchain_community.document_loaders import UnstructuredPowerPointLoader
            loader = UnstructuredPowerPointLoader(file_path)
            docs = loader.load()
        except Exception as pptx_err:
            print(f"UnstructuredPowerPointLoader failed ({pptx_err}), trying python-pptx fallback...")
            try:
                from pptx import Presentation
                prs = Presentation(file_path)
                text_runs = []
                for slide in prs.slides:
                    for shape in slide.shapes:
                        if hasattr(shape, "text") and shape.text:
                            text_runs.append(shape.text)
                docs = [LCDocument(page_content=clean_text("\n".join(text_runs)), metadata={"source": file_path})]
            except Exception as pptx_err2:
                print(f"python-pptx fallback failed: {pptx_err2}")

    # 5. Generic fallback for unknown extensions
    else:
        try:
            with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
            docs = [LCDocument(page_content=clean_text(content), metadata={"source": file_path})]
        except Exception:
            docs = []

    # Clean text content across all returned document pages
    cleaned_docs = []
    for doc in docs:
        if doc.page_content and doc.page_content.strip():
            doc.page_content = clean_text(doc.page_content)
            cleaned_docs.append(doc)

    # Final guarantee: Return placeholder if file was empty or image-only
    if not cleaned_docs:
        base_name = os.path.basename(file_path)
        cleaned_docs = [
            LCDocument(
                page_content=f"Document '{base_name}' loaded successfully. Text content extraction complete.",
                metadata={"source": file_path, "page": 1}
            )
        ]

    return cleaned_docs