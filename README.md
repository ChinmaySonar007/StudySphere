s# StudySphere AI

> **An AI-powered full-stack study workspace** that transforms your documents into interactive knowledge—featuring Retrieval-Augmented Generation (RAG) Q&A, AI-generated study notes, smart flashcards, adaptive quizzes, and visual mind maps.

![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat-square&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.109+-009688?style=flat-square&logo=fastapi&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white)
![ChromaDB](https://img.shields.io/badge/ChromaDB-Vector_Store-orange?style=flat-square)
![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square)

---

## Overview

**StudySphere AI** is a modern, full-stack learning platform built with **Next.js 16 (App Router)** on the frontend and **FastAPI** on the backend. Students and researchers can upload study materials (PDF, DOCX, PPTX, TXT, Markdown, CSV, JSON), which are asynchronously chunked, embedded, and indexed into **ChromaDB**. From there, a resilient multi-provider RAG pipeline powers context-aware Q&A, structured note generation, flashcard decks, multiple-choice quizzes, and interactive **ReactFlow** mind maps.

---

## Key Features

- **Document Ingestion & RAG Q&A**
  - Upload `.pdf`, `.docx`, `.pptx`, `.txt`, `.md`, `.csv`, and `.json` files.
  - Asynchronous background indexing (`UPLOADED` → `PROCESSING` → `READY`) into ChromaDB for semantic retrieval.
  - Ask natural-language questions grounded directly in your uploaded study materials.
- **AI-Generated & Manual Study Notes**
  - Full CRUD note management plus one-click AI note synthesis (`/notes/generate-ai`) scoped to specific documents or topics.
- **Smart Flashcards & Mastery Tracking**
  - Organize cards into decks, track mastery status per card, and auto-generate flashcard decks from your documents via RAG.
- **Interactive Quizzes & Scoring**
  - Create or AI-generate multiple-choice quizzes from study materials, take assessments, and persist quiz scores.
- **Visual Mind Maps**
  - Interactive node-graph mind maps built with **ReactFlow**, supporting both manual editing and AI-generated concept hierarchies.
- **Resilient Multi-Provider AI Pipeline**
  - **LLM Fallback Chain:** Supports **Google Gemini** (`gemini-2.5-flash`, `gemini-2.0-flash`, `gemini-1.5-flash`, `gemini-1.5-pro`) and **xAI Grok** (`grok-2-latest`, `grok-beta`).
  - **Embedding Resilience:** Primary Google Generative AI embeddings (`models/text-embedding-004`) with automatic fallback to local HuggingFace embeddings (`BAAI/bge-small-en-v1.5`).
- **Authentication & Personalization**
  - JWT-based authentication (access + refresh tokens) with `bcrypt` password hashing, plus Google and GitHub OAuth endpoints.
  - User profiles with customizable study goals and Light/Dark/System theme support (`next-themes`).

---

## Architecture

```mermaid
flowchart LR
    Client["Next.js 16 Frontend<br/>(React 19, Tailwind v4, ReactFlow)"]
    API["FastAPI Backend<br/>(JWT Auth, REST APIs, BackgroundTasks)"]
    DB[("PostgreSQL / SQLite<br/>(SQLAlchemy 2.0 + Alembic)")]
    Vector[("ChromaDB<br/>(Vector Embeddings)")]
    LLM["LLM Providers<br/>(Google Gemini / xAI Grok)"]

    Client -- "REST + Bearer JWT" --> API
    API -- "Users, Notes, Decks, Quizzes, Mindmaps" --> DB
    API -- "Chunk Indexing & Similarity Search" --> Vector
    API -- "RAG Prompts & Structured Generation" --> LLM
```

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Framer Motion, ReactFlow, React Hook Form, Zod, Lucide Icons, Sonner |
| **Backend** | Python, FastAPI, Uvicorn, SQLAlchemy 2.0, Alembic, Pydantic v2 (`pydantic-settings`), `python-jose`, `passlib[bcrypt]` |
| **AI & Vector Search** | LangChain, ChromaDB, `google-genai`, `langchain-google-genai`, PyPDF, xAI Grok REST API |
| **Database** | PostgreSQL (`psycopg2-binary`) with automatic SQLite fallback (`studysphere.db`) for zero-config local development |

---

## Project Structure

```text
studysphere/
├── app/                    # Next.js App Router pages & layouts
├── components/             # Reusable UI components & providers (shadcn/ui, ThemeProvider)
├── lib/                    # API client (fetch wrapper with JWT handling) & auth helpers
├── backend/
│   ├── app/
│   │   ├── api/routes/     # FastAPI routers (auth, users, documents, notes, flashcards, quizzes, mindmaps)
│   │   ├── core/           # Configuration (pydantic-settings) & database engine setup
│   │   ├── crud/           # Database CRUD operations
│   │   ├── dependencies/   # Auth & DB session dependencies
│   │   ├── models/         # SQLAlchemy ORM models
│   │   ├── schemas/        # Pydantic request/response schemas
│   │   └── services/       # RAG pipeline, ChromaDB vector store, file upload & indexing services
│   ├── alembic.ini         # Alembic migration configuration
│   └── requirements.txt    # Python dependencies
├── package.json            # Frontend dependencies & scripts
└── LICENSE                 # MIT License
```

---

## Getting Started

### Prerequisites

- **Node.js** `18+` (or `20+` recommended) and `npm`
- **Python** `3.10+` and `pip`
- **PostgreSQL** *(optional — automatically falls back to local SQLite if unavailable)*
- A **Google Gemini API Key** (`GOOGLE_API_KEY`) and/or **xAI Grok API Key** (`GROK_API_KEY` / `XAI_API_KEY`)

---

### 1. Backend Setup (FastAPI)

Navigate to the backend directory:

```bash
cd studysphere/backend
```

Create and activate a virtual environment:

```powershell
# Windows (PowerShell)
python -m venv venv
.\venv\Scripts\Activate.ps1
```

```bash
# macOS / Linux
python3 -m venv venv
source venv/bin/activate
```

Install Python dependencies:

```bash
pip install -r requirements.txt
```

Create a `.env` file inside `studysphere/backend/`:

```env
# Database (uses PostgreSQL if reachable, or use SQLite directly for local dev)
DATABASE_URL=sqlite:///./studysphere.db

# JWT Authentication (replace with a strong random string)
SECRET_KEY=your_super_secret_jwt_key_here
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
REFRESH_TOKEN_EXPIRE_DAYS=7

# AI Provider Keys (at least one recommended)
GOOGLE_API_KEY=your_google_gemini_api_key
GROK_API_KEY=
XAI_API_KEY=

# Storage Directories
UPLOAD_DIR=uploads
CHROMA_DB_DIR=chroma_db
```

Start the FastAPI server:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Once running, the backend exposes:
- **API Root:** `http://localhost:8000`
- **Health Check:** `http://localhost:8000/health`
- **Interactive Swagger Docs:** `http://localhost:8000/docs`
- **ReDoc:** `http://localhost:8000/redoc`

---

### 2. Frontend Setup (Next.js)

Open a new terminal and navigate to the `studysphere` directory:

```bash
cd studysphere
```

Install dependencies:

```bash
npm install
```

*(Optional)* Create a `.env.local` file in `studysphere/` if your backend runs on a non-default URL (defaults to `http://localhost:8000`):

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Start the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

### Useful Scripts (Frontend)

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run format` | Format `.ts` and `.tsx` files with Prettier |

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](./LICENSE) file for details.
