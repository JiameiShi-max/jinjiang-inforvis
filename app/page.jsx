"use client";

/**
 * Host page (Next.js App Router · client component).
 *
 * Layout (Plan A):
 *   ┌──────────────────────────────────────────┐
 *   │           View I  ·  Treemap             │  full-width
 *   ├──────────────────────────┬───────────────┤
 *   │  View II · Network 65%   │ View III 35% │  side-by-side
 *   └──────────────────────────┴───────────────┘
 *
 * Shared state:
 *   selected = { tag, category, semantic_class } | null
 *   — clicking in any view sets it, all three views read from it.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import TreemapView from "../components/TreemapView";
import NetworkView from "../components/NetworkView";
import Sidebar from "../components/Sidebar";

/**
 * HeroDecoration — purely visual right-rail block for the hero section.
 *
 * Uses real data from the loaded dataset so it functions as a teaser for
 * what's about to appear in the views below: the most frequent tags across
 * all four categories, drawn as a loose cluster colored by semantic class,
 * with a small stats panel anchoring the bottom.
 *
 * No interactivity by design — the actual exploration happens in Treemap
 * and Network. This block exists to fill visual weight on the right side
 * of the hero and to introduce the reader to "tags, colored by class."
 */
function HeroDecoration({ data }) {
  // Pick top tags by total count across all four categories.
  const topTags = useMemo(() => {
    if (!data?.freq) return null;
    const totals = new Map();
    const sc = new Map(); // tag → semantic_class
    const enMap = new Map();
    for (const cat of Object.keys(data.freq)) {
      for (const [zh, info] of Object.entries(data.freq[cat])) {
        totals.set(zh, (totals.get(zh) || 0) + (info.count || 0));
        if (info.semantic_class) sc.set(zh, info.semantic_class);
        if (info.en && !enMap.has(zh)) enMap.set(zh, info.en);
      }
    }
    const list = Array.from(totals.entries())
      .map(([zh, count]) => ({
        zh,
        en: enMap.get(zh) || zh,
        count,
        semantic_class: sc.get(zh),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 22);
    return list;
  }, [data]);

  if (!topTags) {
    // Subtle placeholder while data loads, so layout doesn't jump.
    return <div style={{ minHeight: 320 }} />;
  }

  const palette = data.meta.palette;
  // Use only top 12 — fewer rows, fully scannable, no overlap.
  const rows = topTags.slice(0, 12);
  const max = Math.max(...rows.map((r) => r.count));

  return (
    <aside style={{
      paddingTop: 8,
      display: "flex",
      flexDirection: "column",
      gap: 18,
    }}>
      {/* Top tags · horizontal bar chart */}
      <div style={{
        background: "#efe8d8",
        border: "1px solid #c9bfa8",
        padding: "16px 18px 18px",
      }}>
        {/* Chart header */}
        <div style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          marginBottom: 12,
          paddingBottom: 8,
          borderBottom: "1px solid #c9bfa8",
        }}>
          <span style={{
            fontFamily: "'JetBrains Mono', monospace",
            fontSize: 10,
            letterSpacing: ".14em",
            textTransform: "uppercase",
            color: "#4a4540",
          }}>
            The 12 most-tagged words · across all categories
          </span>
        </div>

        {/* Rows */}
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {rows.map((t) => {
            const w = (t.count / max) * 100;
            const color = palette[t.semantic_class] || "#888";
            return (
              <div key={t.zh} style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 110px) 1fr 38px",
                alignItems: "center",
                gap: 10,
              }}>
                {/* Label cell: EN + ZH stacked */}
                <div style={{ minWidth: 0 }}>
                  <div style={{
                    fontFamily: "'Source Serif 4', Georgia, serif",
                    fontWeight: 700,
                    fontSize: 13,
                    lineHeight: 1.15,
                    color: "#1a1a1a",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}>{t.en}</div>
                  <div style={{
                    fontFamily: "'Source Serif 4', Georgia, serif",
                    fontStyle: "italic",
                    fontSize: 11,
                    color: "#4a4540",
                    lineHeight: 1.15,
                  }}>{t.zh}</div>
                </div>
                {/* Bar */}
                <div style={{ position: "relative", height: 18 }}>
                  <div style={{
                    position: "absolute",
                    left: 0, top: 3, bottom: 3,
                    width: `${w}%`,
                    background: color,
                    opacity: 0.85,
                  }} />
                </div>
                {/* Count */}
                <div style={{
                  fontFamily: "'JetBrains Mono', monospace",
                  fontSize: 11,
                  color: "#1a1a1a",
                  textAlign: "right",
                  letterSpacing: ".02em",
                }}>{t.count.toLocaleString()}</div>
              </div>
            );
          })}
        </div>

        {/* Legend */}
        <div style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 14,
          marginTop: 14,
          paddingTop: 10,
          borderTop: "1px solid #c9bfa8",
        }}>
          {data.meta.semantic_classes?.map((sc) => (
            <span key={sc} style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 9.5,
              letterSpacing: ".08em",
              color: "#4a4540",
            }}>
              <span style={{
                width: 10, height: 10,
                background: palette[sc],
                display: "inline-block",
              }} />
              {sc}
            </span>
          ))}
        </div>
      </div>

      {/* Stats strip */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: 0,
        border: "1px solid #1a1a1a",
      }}>
        <Stat n="5,000" label="ranked novels" border />
        <Stat n="225" label="unique content tags" />
        <Stat n="4" label="audience categories" border top />
        <Stat n="4" label="semantic classes" top />
      </div>
    </aside>
  );
}

function Stat({ n, label, border, top }) {
  return (
    <div style={{
      padding: "16px 18px",
      borderRight: border ? "1px solid #1a1a1a" : "none",
      borderTop: top ? "1px solid #1a1a1a" : "none",
      background: "#f6f1e6",
    }}>
      <div style={{
        fontFamily: "'Source Serif 4', Georgia, serif",
        fontWeight: 900,
        fontSize: 32,
        lineHeight: 1,
        letterSpacing: "-0.02em",
        color: "#1a1a1a",
      }}>{n}</div>
      <div style={{
        marginTop: 6,
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 10,
        letterSpacing: ".12em",
        textTransform: "uppercase",
        color: "#4a4540",
      }}>{label}</div>
    </div>
  );
}

/**
 * Insight — small editorial card with a kicker, a big figure, and a
 * one-sentence finding pulled from the actual data. Used in the hero
 * to give readers a reason to keep scrolling.
 */
function Insight({ kicker, figure, figureUnit, body, accent }) {
  return (
    <div style={{
      borderTop: `2px solid ${accent}`,
      paddingTop: 12,
    }}>
      <div style={{
        fontFamily: "'JetBrains Mono', monospace",
        fontSize: 9.5,
        letterSpacing: ".14em",
        textTransform: "uppercase",
        color: accent,
        marginBottom: 6,
      }}>{kicker}</div>
      <div style={{
        display: "flex",
        alignItems: "baseline",
        gap: 6,
        marginBottom: 6,
      }}>
        <span style={{
          fontFamily: "'Source Serif 4', Georgia, serif",
          fontWeight: 900,
          fontSize: 28,
          lineHeight: 1,
          letterSpacing: "-0.02em",
          color: "#1a1a1a",
        }}>{figure}</span>
        <span style={{
          fontFamily: "'JetBrains Mono', monospace",
          fontSize: 9.5,
          letterSpacing: ".06em",
          color: "#4a4540",
          textTransform: "uppercase",
        }}>{figureUnit}</span>
      </div>
      <div style={{
        fontFamily: "'Source Serif 4', Georgia, serif",
        fontSize: 13,
        lineHeight: 1.4,
        color: "#1a1a1a",
      }}>{body}</div>
    </div>
  );
}

export default function Page() {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    Promise.all([
      fetch("/data/tag_freq_by_category.json").then((r) => {
        if (!r.ok) throw new Error("freq " + r.status);
        return r.json();
      }),
      fetch("/data/meta.json").then((r) => {
        if (!r.ok) throw new Error("meta " + r.status);
        return r.json();
      }),
      fetch("/data/tag_cooccurrence.json").then((r) => {
        if (!r.ok) throw new Error("cooc " + r.status);
        return r.json();
      }),
      fetch("/data/books_by_tag_category.json").then((r) => {
        if (!r.ok) throw new Error("books " + r.status);
        return r.json();
      }),
    ])
      .then(([freq, meta, cooc, books]) => {
        setData({ freq, meta, cooc, books });
      })
      .catch((e) => setErr(String(e)));
  }, []);

  // Stable reference so child render effects don't re-fire on every parent
  // re-render (e.g. once the network view starts emitting back).
  const handleSelect = useCallback((s) => setSelected(s), []);

  return (
    <main className="page-shell">
      <div className="pre-line">
        Jinjiang · 5,000 ranked novels · 225 tags · what works, what tropes
      </div>

      {/* Hero intro */}
      <section style={{
        padding: "8px 0 36px",
        borderBottom: "1.5px solid #1a1a1a",
        marginBottom: 28,
      }}>
        <div style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1.45fr) minmax(0, 1fr)",
          gap: 56,
          alignItems: "start",
        }}>
          {/* LEFT: title + body copy + insight teasers */}
          <div>
            <h1 style={{
              fontFamily: "'Source Serif 4', Georgia, serif",
              fontWeight: 900,
              fontSize: "clamp(34px, 4.4vw, 58px)",
              lineHeight: 1.02,
              letterSpacing: "-0.02em",
              margin: "8px 0 22px",
            }}>
              What gets read on Jinjiang —<br />
              and how do you write it?
            </h1>
            <p style={{
              fontFamily: "'Source Serif 4', Georgia, serif",
              fontSize: 17,
              lineHeight: 1.55,
              color: "#1a1a1a",
              margin: 0,
            }}>
              Jinjiang Literature City is the largest Chinese-language platform for women-oriented
              web fiction — millions of readers, hundreds of thousands of writers, all moving on the
              strength of a single ranking. We pulled the top 5,000 novels and the 225 content
              tags they're labeled with to ask two questions a new writer would ask first:
              <em> what subject matter actually pulls readers in</em>, and{" "}
              <em>which tropes keep showing up together</em>?
            </p>
            <p style={{
              fontFamily: "'JetBrains Mono', monospace",
              fontSize: 11,
              letterSpacing: ".14em",
              textTransform: "uppercase",
              color: "#C48B3F",
              marginTop: 22,
              marginBottom: 28,
            }}>
              Three views, one click — every selection threads through all three.
            </p>

            {/* Insight teasers — small data-derived findings to anchor the
                left-bottom whitespace and sell why the dataset is interesting
                before the reader even reaches the views. */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 18,
              marginTop: 8,
            }}>
              <Insight
                kicker="The BG formula"
                figure="710"
                figureUnit="novels"
                body={<>The pairing <em>light + sweet</em> covers 710 novels in the BG ranking — the single most reliable recipe in straight romance.</>}
                accent="#D94F5C"
              />
              <Insight
                kicker="A BL-only language"
                figure="95%"
                figureUnit="of mpreg / 生子"
                body={<>Tropes like <em>mpreg</em>, <em>ABO</em>, <em>younger partner</em> are 80–95% concentrated in BL — they barely appear elsewhere.</>}
                accent="#5B7FB5"
              />
              <Insight
                kicker="No-CP is the lab"
                figure="2–4×"
                figureUnit="denser in plot tags"
                body={<>Without a romance line, no-CP novels lean 2–4× harder on plot mechanisms like <em>system</em>, <em>world-hopping</em>, <em>transmigration</em>.</>}
                accent="#C48B3F"
              />
              <Insight
                kicker="GL is small but clear"
                figure="11.5%"
                figureUnit="carry devoted love"
                body={<>The girls' love pool is tiny — yet over a tenth of every GL novel ships under the same loyal-pair banner.</>}
                accent="#7BA05B"
              />
            </div>
          </div>

          {/* RIGHT: stat block + tag cluster (purely decorative, sourced from real data) */}
          <HeroDecoration data={data} />
        </div>
      </section>

      {err ? (
        <div className="loading">Failed to load data: {err}</div>
      ) : !data ? (
        <div className="loading">Loading data…</div>
      ) : (
        <>
          {/* Top: Treemap full-width */}
          <TreemapView
            freq={data.freq}
            meta={data.meta}
            selectedTag={selected?.tag || null}
            onSelect={handleSelect}
          />

          {/* Bottom: Network 65% + Sidebar 35% side-by-side */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(0, 65fr) minmax(0, 35fr)",
              gap: 24,
              marginTop: 24,
              alignItems: "stretch",
            }}
          >
            <NetworkView
              cooc={data.cooc}
              freq={data.freq}
              meta={data.meta}
              selectedTag={selected?.tag || null}
              selectedCategory={selected?.category || null}
              onSelect={handleSelect}
            />
            <Sidebar
              books={data.books}
              selected={selected}
              meta={data.meta}
              freq={data.freq}
            />
          </div>
        </>
      )}
    </main>
  );
}
