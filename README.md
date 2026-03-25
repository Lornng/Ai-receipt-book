# 📖 Ai-Receipt-Book

> A smart, folder-based receipt management system powered by AI extraction. Upload your receipts, let AI do the reading, and organise everything into custom receipt books.

---

## ✨ Features

| Feature | Description |
|---|---|
| 📂 **Receipt Books** | Create custom folders (books) to organise receipts by project, month, or category |
| 🤖 **AI Extraction** | Upload a receipt image or PDF — AI auto-fills vendor, date, amount, and category |
| ✏️ **Manual Editing** | Every field (title, vendor, date, amount, category, notes) is fully editable |
| 🖼️ **Image Storage** | Receipt images are stored in Supabase Storage alongside their metadata |
| 🔐 **Auth & RLS** | Supabase Auth with Row Level Security — users only ever see their own data |
| 🇲🇾 **GST Flag** | Receipts can be flagged as GST/SST-applicable for tax reporting |
| 📱 **Responsive UI** | Built with Next.js 16 + Tailwind CSS, works on desktop and mobile |

---

## 🏗️ Architecture

```
Ai-receipt-book/
├── frontend/          # Next.js 16 (React 19, TypeScript, Tailwind CSS)
├── backend/           # Express.js REST API (Node.js)
├── ai-service/        # FastAPI AI extraction service (Python)
└── schema.sql         # Supabase PostgreSQL schema + RLS policies
```

### How it works

```
User Browser
    │
    ▼
Next.js Frontend (port 3000)
    │  JWT from Supabase Auth
    ▼
Express.js Backend (port 4000)
    │  ├── Supabase DB (receipt_books, receipts)
    │  ├── Supabase Storage (receipt images)
    │  └── Python AI Service (port 8000)
    │            └── OCR + LLM extraction (mock / pluggable)
    ▼
Supabase (Postgres + Auth + Storage)
```

---

## 🚀 Getting Started

### Prerequisites

- **Node.js** v18+ — [nodejs.org](https://nodejs.org)
- **Python** 3.10+ — [python.org](https://python.org)
- **Supabase account** — [supabase.com](https://supabase.com)

---

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/Ai-receipt-book.git
cd Ai-receipt-book
```

---

### 2. Set up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to **SQL Editor** and run the contents of `schema.sql` to create tables and RLS policies
3. Go to **Storage** → create a new **public bucket** named `receipts`
4. Note down your **Project URL** and **anon public key** from **Settings → API**

---

### 3. Configure environment variables

#### Backend (`backend/.env`)
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
PYTHON_SERVICE_URL=http://localhost:8000
PORT=4000
```

#### Frontend (`frontend/.env.local`)
```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
NEXT_PUBLIC_BACKEND_URL=http://localhost:4000
```

---

### 4. Run the AI Service (Python)

```bash
cd ai-service

# Create a virtual environment
python -m venv venv

# Activate it
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start the service
uvicorn main:app --reload --port 8000
```

The AI service will be available at `http://localhost:8000`

---

### 5. Run the Backend (Node.js)

```bash
cd backend
npm install
node index.js
```

The backend API will be available at `http://localhost:4000`

---

### 6. Run the Frontend (Next.js)

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📡 API Reference

All endpoints (except `/health`) require a `Authorization: Bearer <supabase_jwt>` header.

### Receipt Books

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/books` | List all receipt books for the current user |
| `POST` | `/api/books` | Create a new receipt book |
| `GET` | `/api/health` | Health check |

**POST `/api/books` body:**
```json
{ "name": "March 2025", "description": "Office expenses" }
```

### Receipts

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/books/:bookId/receipts` | List all receipts in a book |
| `POST` | `/api/books/:bookId/upload` | Upload a receipt image/PDF (multipart form, field: `file`) |
| `PATCH` | `/api/receipts/:id` | Update any field of a receipt |
| `DELETE` | `/api/receipts/:id` | Delete a receipt |

**PATCH `/api/receipts/:id` body** (all fields optional):
```json
{
  "title": "TNB Bill",
  "vendor": "Tenaga Nasional Berhad",
  "date": "2025-03-15",
  "amount": 125.50,
  "category": "Utilities",
  "notes": "Office electricity",
  "gst_flag": false
}
```

---

## 🗄️ Database Schema

### `receipt_books`
| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid | Primary key |
| `user_id` | uuid | Owner (FK → auth.users) |
| `name` | text | Book name |
| `description` | text | Optional description |
| `created_at` | timestamptz | Creation timestamp |

### `receipts`
| Column | Type | Description |
|--------|------|-------------|
| `id` | uuid | Primary key |
| `book_id` | uuid | Parent book (FK → receipt_books) |
| `user_id` | uuid | Owner (FK → auth.users) |
| `title` | text | Display name |
| `vendor` | text | Vendor/merchant name |
| `date` | date | Receipt date |
| `amount` | numeric | Total amount |
| `category` | text | Expense category |
| `notes` | text | Free-text notes |
| `gst_flag` | boolean | GST/SST applicable |
| `image_url` | text | Public URL of stored image |
| `ai_raw` | jsonb | Raw AI extraction result |
| `created_at` | timestamptz | Creation timestamp |

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Framer Motion |
| Backend | Node.js, Express.js 5, Multer |
| AI Service | Python, FastAPI, Uvicorn, Pydantic |
| Database | Supabase (PostgreSQL + Auth + Storage) |
| Auth | Supabase Auth (JWT + Row Level Security) |

---

## 🔒 Security

- All database tables have **Row Level Security (RLS)** enabled — users can only access their own data
- The backend validates the **Supabase JWT** on every request before touching the database
- File uploads are restricted to **JPG, PNG, WEBP, and PDF** with a **10 MB** size limit
- Environment variables (`.env`, `.env.local`) are excluded from version control via `.gitignore`

---

## 📄 License

MIT © 2025
