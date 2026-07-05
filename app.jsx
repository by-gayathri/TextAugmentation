// TextForge — React Frontend
// Talks to FastAPI backend at http://localhost:8000
const { useState, useRef, useCallback, useEffect } = React;

const API = "http://localhost:8000";

// ═══════════════════════════════════════════════════════
// Tiny helpers
// ═══════════════════════════════════════════════════════

function Toggle({ on, onToggle }) {
  return (
    <div
      className={`toggle-pill ${on ? "on" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    />
  );
}

function Slider({ label, min, max, step, value, onChange, format }) {
  return (
    <div className="slider-item">
      <label>
        {label}
        <span>{format ? format(value) : value}</span>
      </label>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function downloadCSV(results) {
  if (!results.length) return;
  const keys = Object.keys(results[0]);
  const rows = [
    keys.join(","),
    ...results.map((r) =>
      keys.map((k) => `"${String(r[k]).replace(/"/g, '""')}"`).join(","),
    ),
  ];
  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "textforge_results.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// ═══════════════════════════════════════════════════════
// Warmup Button (pre-loads MarianMT models)
// ═══════════════════════════════════════════════════════

function WarmupButton({ btLang }) {
  const [status, setStatus] = useState("idle"); // idle | loading | done | error
  const [msg, setMsg] = useState("");

  const warmup = async () => {
    setStatus("loading");
    setMsg("Downloading & caching models…");
    try {
      const res = await fetch(`${API}/warmup-backtrans?bt_lang=${btLang}`, {
        method: "POST",
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "Warmup failed");
      }
      const data = await res.json();
      setStatus("done");
      setMsg(`✓ Models ready (${data.lang.toUpperCase()})`);
    } catch (e) {
      setStatus("error");
      setMsg(`✗ ${e.message}`);
    }
  };

  const colors = {
    idle: "var(--ivory-muted)",
    loading: "var(--amber)",
    done: "#5cb85c",
    error: "var(--ember)",
  };

  return (
    <div style={{ marginTop: 12 }}>
      <button
        className="btn-outline"
        style={{ width: "100%", justifyContent: "center", fontSize: "0.62rem" }}
        onClick={warmup}
        disabled={status === "loading" || status === "done"}
      >
        {status === "loading"
          ? "⏳ LOADING MODELS…"
          : status === "done"
            ? "✓ MODELS READY"
            : "⬇ PRE-LOAD BT MODELS"}
      </button>
      {msg && (
        <div
          style={{
            fontSize: "0.58rem",
            color: colors[status],
            marginTop: 6,
            letterSpacing: 1,
            lineHeight: 1.4,
          }}
        >
          {msg}
        </div>
      )}
      <div
        style={{
          fontSize: "0.57rem",
          color: "var(--charcoal-4)",
          marginTop: 6,
          letterSpacing: 1,
          lineHeight: 1.5,
        }}
      >
        First run downloads ~300 MB. Pre-load to avoid timeout on Forge.
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════
// Sidebar
// ═══════════════════════════════════════════════════════

const TECHNIQUES = [
  { key: "synonym", name: "Synonym Replacement", tag: "WORDNET" },
  { key: "swap", name: "Random Swap", tag: "POSITIONAL" },
  { key: "deletion", name: "Random Deletion", tag: "STOCHASTIC" },
  { key: "insertion", name: "Random Insertion", tag: "WORDNET" },
  { key: "backtrans", name: "Back-Translation", tag: "MARIANMT" },
];

function Sidebar({ params, setParams, apiOnline }) {
  const toggle = (key) =>
    setParams((p) => ({
      ...p,
      techniques: { ...p.techniques, [key]: !p.techniques[key] },
    }));

  return (
    <aside className="tf-sidebar">
      {/* Techniques */}
      <div>
        <div className="sidebar-section-label">Techniques</div>
        {TECHNIQUES.map((t) => (
          <div
            className="technique-row"
            key={t.key}
            onClick={() => toggle(t.key)}
          >
            <div>
              <div className="technique-name">{t.name}</div>
              <div className="technique-key">{t.tag}</div>
            </div>
            <Toggle
              on={params.techniques[t.key]}
              onToggle={() => toggle(t.key)}
            />
          </div>
        ))}
      </div>

      {/* Sliders */}
      <div>
        <div className="sidebar-section-label">Parameters</div>
        <div className="slider-group">
          <Slider
            label="Augmentation Intensity"
            min={0.05}
            max={0.5}
            step={0.05}
            value={params.intensity}
            onChange={(v) => setParams((p) => ({ ...p, intensity: v }))}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Variations per Sentence"
            min={1}
            max={5}
            step={1}
            value={params.numVariations}
            onChange={(v) => setParams((p) => ({ ...p, numVariations: v }))}
          />
        </div>
      </div>

      {/* Back-translation lang + warmup */}
      {params.techniques.backtrans && (
        <div>
          <div className="sidebar-section-label">Pivot Language</div>
          <select
            className="tf-select"
            value={params.btLang}
            onChange={(e) =>
              setParams((p) => ({ ...p, btLang: e.target.value }))
            }
          >
            <option value="de">German (de)</option>
            <option value="fr">French (fr)</option>
            <option value="es">Spanish (es)</option>
            <option value="zh">Chinese (zh)</option>
          </select>
          <WarmupButton btLang={params.btLang} />
        </div>
      )}

      {/* API status */}
      <div style={{ marginTop: "auto" }}>
        <div
          className={`tf-api-badge ${apiOnline ? "online" : ""}`}
          style={{ display: "inline-block" }}
        >
          {apiOnline ? "● API ONLINE" : "○ API OFFLINE"}
        </div>
        <div
          style={{
            marginTop: 10,
            fontSize: "0.6rem",
            color: "var(--charcoal-4)",
            letterSpacing: 1,
          }}
        >
          FastAPI · localhost:8000
        </div>
      </div>
    </aside>
  );
}

// ═══════════════════════════════════════════════════════
// Input Panel
// ═══════════════════════════════════════════════════════

function InputPanel({ sentences, setSentences }) {
  const [tab, setTab] = useState("paste");
  const [rawText, setRawText] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [csvColumns, setCsvColumns] = useState([]);
  const [csvData, setCsvData] = useState(null);
  const [selectedCol, setSelectedCol] = useState("");
  const fileRef = useRef();

  const applyPaste = (text) => {
    const lines = text
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    setSentences(lines);
  };

  const handleFile = async (file) => {
    if (!file) return;
    if (file.name.endsWith(".csv")) {
      const form = new FormData();
      form.append("file", file);
      try {
        const res = await fetch(`${API}/upload-csv-columns`, {
          method: "POST",
          body: form,
        });
        const data = await res.json();
        setCsvColumns(data.columns);
        setCsvData(data.content);
        setSelectedCol(data.columns[0] || "");
      } catch {
        alert("Could not parse CSV. Is the API running?");
      }
    } else {
      const text = await file.text();
      setRawText(text);
      applyPaste(text);
    }
  };

  useEffect(() => {
    if (!csvData || !selectedCol) return;
    const lines = csvData.split("\n");
    const header = lines[0]
      .split(",")
      .map((h) => h.trim().replace(/^"|"$/g, ""));
    const colIdx = header.indexOf(selectedCol);
    if (colIdx < 0) return;
    const rows = lines
      .slice(1)
      .map((l) => l.split(",")[colIdx]?.trim().replace(/^"|"$/g, ""))
      .filter(Boolean);
    setSentences(rows);
  }, [selectedCol, csvData]);

  return (
    <div>
      <div className="tab-row">
        {["paste", "upload"].map((t) => (
          <button
            key={t}
            className={`tab-btn ${tab === t ? "active" : ""}`}
            onClick={() => setTab(t)}
          >
            {t === "paste" ? "Paste Text" : "Upload File"}
          </button>
        ))}
      </div>

      {tab === "paste" && (
        <>
          <textarea
            className="tf-textarea"
            placeholder="Paste your text here. Each line is treated as a separate sentence…"
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              applyPaste(e.target.value);
            }}
          />
          {sentences.length > 0 && (
            <div
              style={{
                fontSize: "0.62rem",
                color: "var(--ivory-muted)",
                marginTop: 8,
                letterSpacing: 2,
              }}
            >
              {sentences.length} SENTENCE{sentences.length !== 1 ? "S" : ""}{" "}
              DETECTED
            </div>
          )}
        </>
      )}

      {tab === "upload" && (
        <>
          <div
            className={`drop-zone ${dragOver ? "drag-over" : ""}`}
            onClick={() => fileRef.current.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFile(e.dataTransfer.files[0]);
            }}
          >
            <div className="drop-zone-icon">⬆</div>
            <div className="drop-zone-text">
              Drop a file here or click to browse
            </div>
            <div className="drop-zone-sub">CSV · TXT</div>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.txt"
            style={{ display: "none" }}
            onChange={(e) => handleFile(e.target.files[0])}
          />

          {csvColumns.length > 0 && (
            <div className="col-picker-wrap">
              <span className="col-picker-label">Text Column</span>
              <select
                className="tf-select"
                style={{ flex: 1 }}
                value={selectedCol}
                onChange={(e) => setSelectedCol(e.target.value)}
              >
                {csvColumns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {sentences.length > 0 && (
                <span
                  style={{
                    fontSize: "0.6rem",
                    color: "var(--ember)",
                    letterSpacing: 2,
                    whiteSpace: "nowrap",
                  }}
                >
                  {sentences.length} ROWS
                </span>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════
// Results
// ═══════════════════════════════════════════════════════

function StatStrip({ results, numVariations }) {
  const origWords = results.reduce(
    (s, r) => s + r.original.split(" ").length,
    0,
  );
  const augWords = results.reduce(
    (s, r) => s + r.augmented.split(" ").length,
    0,
  );
  const delta = origWords
    ? (Math.abs(augWords - origWords) / origWords) * 100
    : 0;
  const unique = new Set(results.map((r) => r.original)).size;

  return (
    <div className="stat-strip">
      {[
        { num: unique, lbl: "Input Sentences" },
        { num: results.length, lbl: "Augmented Outputs" },
        { num: numVariations, lbl: "Variations Each" },
        { num: `${delta.toFixed(1)}%`, lbl: "Word-Count Δ" },
      ].map((s, i) => (
        <div className="stat-cell" key={i}>
          <div className="stat-num">{s.num}</div>
          <div className="stat-lbl">{s.lbl}</div>
        </div>
      ))}
    </div>
  );
}

function CompareView({ results }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? results : results.slice(0, 10);

  return (
    <div>
      <div className="compare-header-row">
        <div className="compare-col-label orig">▸ Original</div>
        <div className="compare-col-label aug">▸ Augmented</div>
      </div>
      <div className="compare-rows results-scroll">
        {visible.map((r, i) => (
          <div
            className="compare-row-pair"
            key={i}
            style={{ animationDelay: `${(i % 10) * 40}ms` }}
          >
            <div className="compare-cell">{r.original}</div>
            <div className="compare-cell aug-cell">
              {r.augmented}
              <div>
                <span className="tech-chip">{r.techniques}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
      {results.length > 10 && (
        <div className="show-more-row">
          <button className="btn-outline" onClick={() => setShowAll((v) => !v)}>
            {showAll ? "▲ Show Less" : `▼ Show All ${results.length} Results`}
          </button>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════
// Main App
// ═══════════════════════════════════════════════════════

function App() {
  const [params, setParams] = useState({
    techniques: {
      synonym: true,
      swap: true,
      deletion: false,
      insertion: false,
      backtrans: false,
    },
    intensity: 0.2,
    numVariations: 2,
    btLang: "de",
  });
  const [sentences, setSentences] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressMsg, setProgressMsg] = useState("");
  const [error, setError] = useState("");
  const [apiOnline, setApiOnline] = useState(false);

  // Ping API on mount
  useEffect(() => {
    fetch(`${API}/docs`)
      .then(() => setApiOnline(true))
      .catch(() => setApiOnline(false));
  }, []);

  const handleForge = async () => {
    setError("");
    if (!sentences.length) {
      setError("No sentences loaded. Paste text or upload a file.");
      return;
    }
    if (!Object.values(params.techniques).some(Boolean)) {
      setError("Enable at least one technique in the sidebar.");
      return;
    }

    setLoading(true);
    setProgress(5);
    setProgressMsg("Connecting to augmentation pipeline…");

    try {
      // Simulate chunked progress while waiting
      const ticker = setInterval(() => {
        setProgress((p) => Math.min(p + 3, 88));
        setProgressMsg("Processing sentences…");
      }, 300);

      const res = await fetch(`${API}/augment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sentences,
          techniques: params.techniques,
          intensity: params.intensity,
          num_variations: params.numVariations,
          bt_lang: params.btLang,
        }),
      });

      clearInterval(ticker);

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.detail || "API error");
      }

      const data = await res.json();
      setProgress(100);
      setProgressMsg("Done!");
      setResults(data);
    } catch (e) {
      setError(`${e.message}. Is the FastAPI server running at ${API}?`);
    } finally {
      setLoading(false);
      setTimeout(() => {
        setProgress(0);
        setProgressMsg("");
      }, 1200);
    }
  };

  return (
    <div className="tf-shell">
      {/* Header */}
      <header className="tf-header">
        <div className="tf-logo">
          <div className="tf-logo-text">
            TEXT<span>FORGE</span>
          </div>
          <div className="tf-logo-tag">NLP Augmentation Studio</div>
        </div>
        <div className="tf-header-meta">
          <div className={`tf-api-badge ${apiOnline ? "online" : ""}`}>
            {apiOnline ? "● LIVE" : "○ OFFLINE"}
          </div>
        </div>
      </header>

      {/* Sidebar */}
      <Sidebar params={params} setParams={setParams} apiOnline={apiOnline} />

      {/* Main */}
      <main className="tf-main">
        <section className="tf-intro-card">
          <p className="tf-kicker">Premium editorial augmentation studio</p>
          <h1 className="tf-intro-title">
            Craft nuanced language variations with precision and elegance.
          </h1>
          <p className="tf-intro-subtitle">
            Curate each transformation with controlled intensity, compare every
            revision side-by-side, and export polished outputs for production.
          </p>
        </section>

        {/* Input */}
        <section className="panel-card">
          <div className="section-title">01 — Input</div>
          <InputPanel sentences={sentences} setSentences={setSentences} />
        </section>

        {/* Error */}
        {error && <div className="tf-alert">{error}</div>}

        {/* Run */}
        <section className="panel-card panel-card-compact">
          <div className="tf-action-bar">
            <button
              className="btn-forge"
              onClick={handleForge}
              disabled={loading}
            >
              {loading ? "⚙ FORGING…" : "⚡ Augment"}
            </button>
            {sentences.length > 0 && (
              <span className="tf-run-meta">
                {sentences.length} × {params.numVariations} ={" "}
                {sentences.length * params.numVariations} outputs
              </span>
            )}
          </div>
        </section>

        {/* Progress */}
        {loading && (
          <div>
            <div className="progress-wrap">
              <div className="progress-bar" style={{ width: `${progress}%` }} />
            </div>
            <div className="progress-label">{progressMsg}</div>
          </div>
        )}

        {/* Results */}
        {results.length > 0 && !loading && (
          <>
            <section className="panel-card">
              <div className="section-title">02 — Statistics</div>
              <StatStrip
                results={results}
                numVariations={params.numVariations}
              />
            </section>

            <section className="panel-card">
              <div className="section-title">03 — Compare View</div>
              <CompareView results={results} />
            </section>

            <div className="tf-footer">
              <button
                className="btn-forge"
                onClick={() => downloadCSV(results)}
              >
                ⬇ Download CSV
              </button>
              <button className="btn-outline" onClick={() => setResults([])}>
                ✕ Clear Results
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(<App />);
