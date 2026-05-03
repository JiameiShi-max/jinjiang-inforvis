"use client";

/**
 * Sidebar — book detail panel (View III).
 * Subscribes to the same `selected` state as Treemap and Network.
 * Shows up to 10 top-ranked novels for the clicked tag in the chosen category.
 *
 * Visual language matches Treemap and NetworkView:
 *   #f6f1e6 paper background, #1a1a1a ink, Source Serif 4 + JetBrains Mono.
 *
 * @author Yuehan
 */

export default function Sidebar({ books, selected, meta, freq }) {
  // ─── Empty state ────────────────────────────────────────────────────
  if (!selected) {
    return (
      <aside style={asideStyle}>
        <div style={pretitle}>View III · The books</div>
        <h3 style={emptyHeading}>Pick a tag, see what works</h3>
        <p style={emptyHint}>
          Click anywhere in the treemap or network to pull up the top-ranked
          novels in that pocket — a quick reference for what readers are
          actually showing up for.
        </p>
      </aside>
    );
  }

  const list = books?.[selected.category]?.[selected.tag] || [];
  const cat = meta?.category_meta?.[selected.category];
  const swatch = meta?.palette?.[selected.semantic_class] || "#888";
  const en = freq?.[selected.category]?.[selected.tag]?.en || selected.tag;

  return (
    <aside style={asideStyle}>
      <div style={pretitle}>View III · The books</div>

      <div style={{ borderBottom: "1.5px solid #1a1a1a", paddingBottom: 14, marginBottom: 16 }}>
        <h3 style={headingEn}>{en}</h3>
        <div style={headingZh}>{selected.tag}</div>

        <div style={metaRow}>
          <span style={metaPill}>
            <span style={{ ...swatchDot, background: swatch }} />
            {selected.semantic_class}
          </span>
          {cat && (
            <span style={metaPill}>
              {cat.short} · {cat.en}
            </span>
          )}
          <span style={metaPill}>{list.length} novels</span>
        </div>
      </div>

      {list.length === 0 ? (
        <div style={noBooks}>No books indexed for this tag in {cat?.en || selected.category}.</div>
      ) : (
        <ol style={listStyle}>
          {list.map((b, i) => (
            <li key={b.novel_id ?? i} style={itemStyle}>
              <span style={rankNum}>{String(i + 1).padStart(2, "0")}</span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={bookTitle}>{b.title}</div>
                <div style={bookIntro}>{truncate(b.intro, 140)}</div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}

// ─── Helpers ────────────────────────────────────────────────────────────
function truncate(s, n) {
  if (!s) return "";
  return s.length > n ? s.slice(0, n).trimEnd() + "…" : s;
}

// ─── Styles (match Treemap/Network design system) ──────────────────────
const asideStyle = {
  background: "#f6f1e6",
  border: "1px solid #c9bfa8",
  padding: "28px 28px 32px",
  marginTop: 0,
  height: "100%",
  minHeight: 560,
  overflowY: "auto",
  fontFamily: "'Inter Tight', sans-serif",
};

const pretitle = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 11,
  letterSpacing: ".18em",
  textTransform: "uppercase",
  color: "#C48B3F",
  marginBottom: 8,
};

const headingEn = {
  fontFamily: "'Source Serif 4', Georgia, serif",
  fontWeight: 900,
  fontSize: "clamp(20px, 1.8vw, 28px)",
  lineHeight: 1.1,
  letterSpacing: "-0.015em",
  margin: "4px 0 4px",
};

const headingZh = {
  fontFamily: "'Source Serif 4', Georgia, serif",
  fontStyle: "italic",
  fontSize: 16,
  color: "#4a4540",
  marginBottom: 12,
};

const metaRow = {
  display: "flex",
  flexWrap: "wrap",
  gap: 6,
  alignItems: "center",
};

const metaPill = {
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "3px 9px",
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 10,
  letterSpacing: ".08em",
  textTransform: "uppercase",
  border: "1px solid #c9bfa8",
  borderRadius: 999,
  color: "#1a1a1a",
  background: "#efe8d8",
};

const swatchDot = {
  width: 8,
  height: 8,
  borderRadius: 999,
  display: "inline-block",
  border: ".5px solid rgba(0,0,0,.2)",
};

const emptyHeading = {
  fontFamily: "'Source Serif 4', Georgia, serif",
  fontWeight: 900,
  fontSize: 22,
  margin: "8px 0 12px",
  color: "#1a1a1a",
};

const emptyHint = {
  fontFamily: "'Source Serif 4', Georgia, serif",
  fontSize: 14,
  lineHeight: 1.5,
  color: "#4a4540",
  margin: 0,
};

const listStyle = {
  listStyle: "none",
  padding: 0,
  margin: 0,
};

const itemStyle = {
  display: "flex",
  gap: 12,
  padding: "12px 0",
  borderBottom: "1px dashed #c9bfa8",
  alignItems: "flex-start",
};

const rankNum = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 11,
  letterSpacing: ".06em",
  color: "#C48B3F",
  flexShrink: 0,
  width: 22,
  paddingTop: 2,
};

const bookTitle = {
  fontFamily: "'Source Serif 4', Georgia, serif",
  fontWeight: 600,
  fontSize: 14,
  lineHeight: 1.3,
  color: "#1a1a1a",
  marginBottom: 4,
};

const bookIntro = {
  fontFamily: "'Source Serif 4', Georgia, serif",
  fontSize: 12.5,
  lineHeight: 1.45,
  color: "#4a4540",
};

const noBooks = {
  fontFamily: "'JetBrains Mono', monospace",
  fontSize: 12,
  color: "#4a4540",
  padding: "20px 0",
};
