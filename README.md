# ⚡ TextForge — React Edition

React + HTML/CSS frontend · FastAPI backend · NLP augmentation pipeline.

---

## Project Structure

```
textforge_react/
├── index.html        ← HTML entry point (loads React via CDN)
├── app.jsx           ← React UI (Babel-transpiled in browser)
├── styles.css        ← Full design system stylesheet
├── server.py         ← FastAPI REST backend
├── augmentor.py      ← NLP augmentation engine (unchanged)
└── requirements.txt  ← Python dependencies
```

---

## Quick Start

### 1. Install Python dependencies

```bash
python -m venv .venv
source .venv/bin/activate     # macOS/Linux
# .venv\Scripts\activate      # Windows

pip install -r requirements.txt
```

### 2. Start the FastAPI backend

```bash
uvicorn server:app --reload --port 8000
```

API docs available at: **http://localhost:8000/docs**

### 3. Open the frontend

Open `index.html` directly in your browser, **or** serve it with any static server:

```bash
# Python built-in server (from the project folder)
python -m http.server 3000
# → open http://localhost:3000
```

> The React app talks to `http://localhost:8000`.  
> Keep the `uvicorn` process running in a separate terminal.

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/augment` | Augment a list of sentences |
| `POST` | `/upload-csv-columns` | Parse CSV headers for column picker |
| `GET`  | `/docs` | Interactive Swagger UI |

### `/augment` payload example

```json
{
  "sentences": ["The quick brown fox jumps over the lazy dog."],
  "techniques": { "synonym": true, "swap": true, "deletion": false, "backtrans": false },
  "intensity": 0.2,
  "num_variations": 2,
  "bt_lang": "de"
}
```

---

## Features

- **Paste or upload** text (CSV with column picker, or plain `.txt`)
- **Four techniques**: Synonym Replacement · Random Swap · Random Deletion · Back-Translation
- **Toggle switches** and **sliders** in the sidebar for full control
- **Live progress bar** during augmentation
- **Side-by-side compare view** with per-row technique badges
- **One-click CSV export** (client-side, no extra request needed)
- **API status indicator** in header and sidebar

---

## Performance Notes

- Synonym, Swap, Deletion — instant, fully offline  
- Back-Translation — downloads ~300 MB MarianMT models on first use, then cached locally  
- GPU recommended for large datasets with Back-Translation enabled
