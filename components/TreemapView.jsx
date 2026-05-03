"use client";

/**
 * View 1 · TreemapView (Next.js client component)
 * ─────────────────────────────────────────────────────────────────────
 * Hierarchy:
 *     root
 *      ├─ category  (言情 / 纯爱 / 百合 / 无CP)            ← partition
 *      │   └─ semantic_class  (Tone / Plot / Relationship / Setting) ← optional inner group
 *      │        └─ tag (leaf, value = count)
 *
 * Visual encoding:
 *     • area  = tag frequency in that category
 *     • color = semantic class (4-way categorical)
 *     • category headers along the top of each top-level rectangle
 *
 * Interactions:
 *     • hover  → tooltip (English-first, 中文 underneath, count + share)
 *     • click  → emits { tag, category, semantic_class } via props.onSelect
 *     • selectedTag prop → highlights the matching cell
 *     • UI controls: min-count chips, "group by semantic class" toggle, layout chips
 *
 * Data contract (loaded by parent, passed in):
 *     freq   : { [category]: { [tag]: { count, semantic_class } } }
 *     meta   : { palette, category_meta, semantic_classes, ... }
 *
 * @author Jiamei (View I owner) · Jiamei + Yuehan (data + design system)
 */

import { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import styles from "./TreemapView.module.css";

const CATEGORIES = ["言情", "纯爱", "百合", "无CP"];

// EN glossary used to live as a hardcoded ~150-line dict here; it now lives in
// scripts/semantic_classes.json (_glossary_en) and is merged into the freq JSON
// at preprocess time, so each tag's English label is read directly off
// freq[cat][tag].en. Single source of truth, shared with Yuehan's Network view.

export default function TreemapView({
  freq,
  meta,
  selectedTag = null,
  onSelect = () => {},
  width = 1200,
  height = 700,
}) {
  const svgRef = useRef(null);
  const wrapRef = useRef(null);

  const [minCount, setMinCount]   = useState(5);
  const [groupBySC, setGroupBySC] = useState(true);
  const [layout, setLayout]       = useState("squarify");
  // When ON, every category gets equal area regardless of novel count, so
  // the small categories (GL ~132 books, NoCP ~101) are actually readable.
  // When OFF, true proportional sizing — communicates the platform's BG/BL
  // dominance honestly. Toggle is a deliberate design-choice for users.
  const [normalizeCats, setNormalizeCats] = useState(true);

  // Build hierarchy from props
  const tree = useMemo(() => {
    const palette = meta.palette;
    const catMeta = meta.category_meta;
    const cats = CATEGORIES.map((cat) => {
      const tagsRaw = Object.entries(freq[cat] || {})
        .filter(([, v]) => v.count >= minCount)
        .map(([tag, v]) => {
          const color = palette[v.semantic_class];
          if (!color && process.env.NODE_ENV === "development") {
            // eslint-disable-next-line no-console
            console.warn(`[TreemapView] no palette entry for semantic_class="${v.semantic_class}" (tag=${tag})`);
          }
          return {
            name: tag,
            en: v.en || tag,
            value: v.count,
            semantic_class: v.semantic_class,
            color: color || "#888",
            category: cat,
          };
        });
      const catTotal = tagsRaw.reduce((s, t) => s + t.value, 0) || 1;
      // Stamp catTotal onto each leaf so the .sum() below can normalize.
      const tags = tagsRaw.map((t) => ({ ...t, __catTotal: catTotal }));

      let children;
      if (groupBySC) {
        const buckets = d3.group(tags, (d) => d.semantic_class);
        children = [...buckets].map(([sc, kids]) => ({
          name: sc, semantic: true, color: palette[sc] || "#888",
          children: kids.sort((a, b) => b.value - a.value),
        }));
      } else {
        children = tags.sort((a, b) => b.value - a.value);
      }
      return {
        name: cat,
        en: catMeta[cat]?.en || cat,
        short: catMeta[cat]?.short || cat,
        color: catMeta[cat]?.color || "#444",
        catTotal,
        children,
      };
    }).filter((d) => (d.children || []).length);
    return { name: "root", children: cats };
  }, [freq, meta, minCount, groupBySC]);

  // Render
  useEffect(() => {
    const W = width, H = height;
    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    svg.attr("viewBox", `0 0 ${W} ${H}`);

    const root = d3.hierarchy(tree)
      .sum((d) => {
        if (!d.value) return 0;
        // In normalize mode, scale each leaf by 1/catTotal so each category
        // sub-tree sums to ~1. The __catTotal field is stamped onto every
        // leaf node by the tree-building memo above (see tags.map).
        if (normalizeCats && d.__catTotal) return d.value / d.__catTotal;
        return d.value;
      })
      .sort((a, b) => b.value - a.value);

    const tile =
      layout === "binary"    ? d3.treemapBinary :
      layout === "sliceDice" ? d3.treemapSliceDice :
                               d3.treemapSquarify.ratio(1.4);

    d3.treemap()
      .size([W, H])
      .tile(tile)
      .paddingOuter(2)
      .paddingTop((d) => {
        if (d.depth === 0) return 36;
        // depth 1 = a category. Reduce semantic-class header height when the
        // category itself is short (GL/NoCP at ~5% height) — otherwise the
        // 18px banner eats almost everything and tag cells are unreadable.
        if (d.depth === 1 && groupBySC) {
          const h = d.y1 - d.y0;
          return h < 100 ? 0 : (h < 200 ? 12 : 18);
        }
        return 0;
      })
      .paddingInner(1)
      .round(true)(root);

    // Top-level: category band
    const cat = svg.append("g").selectAll("g.cat")
      .data(root.children || []).enter().append("g").attr("class", "cat");

    cat.append("rect")
      .attr("x", (d) => d.x0).attr("y", (d) => d.y0)
      .attr("width", (d) => d.x1 - d.x0).attr("height", 32)
      .attr("fill", (d) => d.data.color);
    cat.append("rect")
      .attr("x", (d) => d.x0).attr("y", (d) => d.y0 + 32)
      .attr("width", (d) => d.x1 - d.x0)
      .attr("height", (d) => Math.max(0, d.y1 - d.y0 - 32))
      .attr("fill", "none")
      .attr("stroke", (d) => d.data.color).attr("stroke-opacity", 0.45)
      .attr("stroke-width", 0.75);
    cat.append("text")
      .attr("x", (d) => d.x0 + 12).attr("y", (d) => d.y0 + 15)
      .attr("class", "cat-label")
      .text((d) => `${d.data.short} · ${d.data.en}`);
    cat.append("text")
      .attr("x", (d) => d.x0 + 12).attr("y", (d) => d.y0 + 27)
      .attr("class", "cat-sub")
      .text((d) => d.data.name);
    cat.append("text")
      .attr("x", (d) => d.x1 - 12).attr("y", (d) => d.y0 + 21)
      .attr("text-anchor", "end").attr("class", "cat-meta")
      .text((d) => {
        const tags   = d.descendants().filter((x) => !x.children).length;
        const novels = meta.novels_per_cat?.[d.data.name];
        // Banner space competes with cat-label on the left (~140px). Pick the
        // shortest form that still fits, so narrow categories don't truncate
        // mid-word ("132 novels · 31 ta…").
        const w = d.x1 - d.x0;
        const avail = w - 160;          // 12 left pad + ~140 for cat-label + 12 right pad
        if (avail < 60) return "";
        if (avail < 120 && novels != null) return `${novels.toLocaleString()} · ${tags}`;
        return novels != null
          ? `${novels.toLocaleString()} novels · ${tags} tags`
          : `${tags} tags`;
      });

    // Optional semantic-class sub-band — skip for short parent categories
    // (GL/NoCP) where the band would dominate the limited vertical space.
    if (groupBySC) {
      const scNodes = root.descendants().filter((d) => {
        if (d.depth !== 2) return false;
        const parentH = d.parent.y1 - d.parent.y0;
        return parentH >= 100;
      });
      const sc = svg.append("g").selectAll("g.sc")
        .data(scNodes).enter().append("g").attr("class", "sc");
      sc.append("rect")
        .attr("x", (d) => d.x0).attr("y", (d) => d.y0)
        .attr("width", (d) => d.x1 - d.x0).attr("height", 16)
        .attr("fill", (d) => d.data.color).attr("fill-opacity", 0.85);
      sc.append("text")
        .attr("x", (d) => d.x0 + 6).attr("y", (d) => d.y0 + 12)
        .attr("class", "sc-label")
        .text((d) => {
          const w = d.x1 - d.x0;
          if (w < 60) return "";
          const lbl = d.data.name.toUpperCase();
          const max = Math.max(4, Math.floor((w - 12) / 6));
          return lbl.length > max ? lbl.slice(0, max - 1) + "…" : lbl;
        });
    }

    // Leaves (tags)
    const leaves = root.leaves().filter((d) => d.x1 - d.x0 > 0 && d.y1 - d.y0 > 0);
    const cell = svg.append("g").selectAll("g.cell")
      .data(leaves).enter().append("g").attr("class", "cell")
      .style("cursor", "pointer")
      .on("click", (e, d) => {
        // Toggle: clicking the already-selected tile clears the selection
        if (selectedTag === d.data.name) {
          onSelect(null);
        } else {
          onSelect({
            tag: d.data.name,
            category: d.data.category,
            semantic_class: d.data.semantic_class,
          });
        }
      })
      .on("mousemove", (e, d) => showTip(e, d))
      .on("mouseleave", () => hideTip());

    cell.append("rect")
      .attr("class", "tile")
      .attr("x", (d) => d.x0).attr("y", (d) => d.y0)
      .attr("width", (d) => Math.max(0, d.x1 - d.x0))
      .attr("height", (d) => Math.max(0, d.y1 - d.y0))
      .attr("fill", (d) => d.data.color)
      .attr("fill-opacity", (d) => {
        // Use original counts (data.value), not hierarchy .value, so opacity
        // remains meaningful in both Equal and Proportional sizing modes.
        const max = d3.max(d.parent.children, (k) => k.data?.value || 0) || 1;
        return 0.40 + 0.45 * (d.data.value / max);
      })
      .attr("stroke", (d) => d.data.color)
      .attr("stroke-opacity", 0.5)
      .attr("stroke-width", 0.6);

    // ─── Strong-highlight overlay ──────────────────────────────────────
    // When a tag is selected, dim every non-matching cell so the chosen
    // tile pops; outline the chosen tile with a heavy ink stroke and drop
    // a small marker triangle above it for at-a-glance locatability.
    if (selectedTag) {
      cell.select("rect.tile")
        .attr("fill-opacity", (d) => {
          const isSel = d.data.name === selectedTag;
          if (isSel) return 1;
          // Same semantic_class as the selection? keep at 0.18 so the user
          // gets a soft sense of "related"; everything else fully muted.
          const selMatch = leaves.find(l => l.data.name === selectedTag);
          const sameSC = selMatch && d.data.semantic_class === selMatch.data.semantic_class;
          return sameSC ? 0.18 : 0.08;
        })
        .attr("stroke", (d) => d.data.name === selectedTag ? "#1a1a1a" : d.data.color)
        .attr("stroke-opacity", (d) => d.data.name === selectedTag ? 1 : 0.15)
        .attr("stroke-width", (d) => d.data.name === selectedTag ? 4 : 0.6);

      // Marker: small filled triangle at the top-center of the selected tile,
      // pointing down into the cell. Visible even when the cell itself is tiny.
      const sel = leaves.find(l => l.data.name === selectedTag);
      if (sel) {
        const cx = (sel.x0 + sel.x1) / 2;
        const top = sel.y0;
        svg.append("path")
          .attr("class", "selection-marker")
          .attr("d", `M ${cx - 6} ${top - 10} L ${cx + 6} ${top - 10} L ${cx} ${top - 1} Z`)
          .attr("fill", "#1a1a1a")
          .attr("stroke", "#f6f1e6")
          .attr("stroke-width", 1.5)
          .style("pointer-events", "none");
      }
    }

    cell.append("text")
      .attr("x", (d) => d.x0 + 7).attr("y", (d) => d.y0 + (groupBySC ? 32 : 18))
      .attr("class", "tag-en")
      .text((d) => {
        // Reserve ~28px on the right edge for the value number, otherwise the
        // truncated English label collides with the count (seen as e.g. "sli.64",
        // "ABO 83") in narrow cells. Skip label entirely if the cell is too narrow.
        const w = d.x1 - d.x0;
        if (w < 44) return "";
        return fitText(d.data.en, w - 36, 7);
      });
    cell.append("text")
      .attr("x", (d) => d.x0 + 7).attr("y", (d) => d.y0 + (groupBySC ? 46 : 32))
      .attr("class", "tag-zh")
      .text((d) => {
        const w = d.x1 - d.x0, h = d.y1 - d.y0;
        if (w < 60 || h < (groupBySC ? 52 : 40)) return "";
        return d.data.name;
      });
    cell.append("text")
      .attr("x", (d) => d.x1 - 7).attr("y", (d) => d.y1 - 7)
      .attr("text-anchor", "end").attr("class", "tag-val")
      .text((d) => {
        // Only show the count when the cell is roomy enough that it won't
        // overlap the EN label above. Cells smaller than this are conveyed
        // by area + tooltip alone.
        const w = d.x1 - d.x0, h = d.y1 - d.y0;
        if (w < 50 || h < 30) return "";
        return d.data.value;
      });

    // Fade non-selected labels in lockstep with the dim mask above so the
    // chosen tile reads cleanly as "the one".
    if (selectedTag) {
      cell.selectAll("text")
        .attr("opacity", function() {
          const d = d3.select(this.parentNode).datum();
          return d.data.name === selectedTag ? 1 : 0.18;
        });
    }

    // Tooltip helpers
    const tip = d3.select(wrapRef.current).select(`.${styles.tip}`);
    function showTip(event, d) {
      // Use __catTotal (real total, not parent sum) so the share is always
      // "% of this category" — works whether sizing is Equal or Proportional.
      const denom = d.data.__catTotal || d.parent.children.reduce((s, k) => s + (k.data?.value || k.value || 0), 0);
      const pct = ((d.data.value / denom) * 100).toFixed(1);
      tip.style("display", "block").html(
        `<div class="t-en">${d.data.en}</div>` +
        `<div class="t-zh">${d.data.name}</div>` +
        `<div class="t-row"><span class="sw" style="background:${d.data.color}"></span>${d.data.semantic_class}</div>` +
        `<div class="t-val">${d.data.value} novels · ${pct}% of ${d.data.category}</div>` +
        `<div class="t-hint">click to filter network →</div>`
      );
      const r = wrapRef.current.getBoundingClientRect();
      const x = Math.min(event.clientX - r.left + 14, r.width - 240);
      const y = Math.min(event.clientY - r.top + 14, r.height - 130);
      tip.style("left", x + "px").style("top", y + "px");
    }
    function hideTip() { tip.style("display", "none"); }

    function fitText(s, maxPx, charPx) {
      if (maxPx < 30) return "";
      const max = Math.max(3, Math.floor(maxPx / charPx));
      return s.length > max ? s.slice(0, max - 1) + "…" : s;
    }
  }, [tree, meta, layout, selectedTag, groupBySC, normalizeCats, width, height, onSelect]);

  return (
    <div className={styles["tm-view"]}>
      <header className={styles["tm-header"]}>
        <div className={styles["tm-title-line"]}>
          <span className={styles.kicker}>View I · What's hot</span>
          <h2>What kinds of stories get readers hooked?</h2>
          <p>
            5,000 top-ranked Jinjiang novels, split by audience type — straight romance (BG),
            boys' love (BL), girls' love (GL), and gen / no-CP. Inside each block, every
            rectangle is a content <strong>tag</strong> sized by how many novels carry it;
            color encodes its <strong>semantic class</strong> (emotional tone, plot mechanism,
            relationship type, setting). Hover for details — click any tag to see who it
            travels with in the network below.
          </p>
        </div>
      </header>

      <div className={styles["tm-controls"]}>
        <div className={styles.ctl}>
          <span className={styles["ctl-lbl"]}>Min count</span>
          <div className={styles["chip-row"]}>
            {[2, 3, 5, 8, 15].map((n) => (
              <button key={n}
                className={`${styles.chip} ${minCount === n ? styles.active : ""}`}
                onClick={() => setMinCount(n)}>≥ {n}</button>
            ))}
          </div>
        </div>
        <div className={styles.ctl}>
          <span className={styles["ctl-lbl"]}>Layout</span>
          <div className={styles["chip-row"]}>
            {[
              ["squarify",  "Squarified"],
              ["binary",    "Binary"],
              ["sliceDice", "Slice · dice"],
            ].map(([id, lbl]) => (
              <button key={id}
                className={`${styles.chip} ${layout === id ? styles.active : ""}`}
                onClick={() => setLayout(id)}>{lbl}</button>
            ))}
          </div>
        </div>
        <div className={styles.ctl}>
          <span className={styles["ctl-lbl"]}>Group by class</span>
          <button
            className={`${styles.chip} ${groupBySC ? styles.active : ""}`}
            onClick={() => setGroupBySC(!groupBySC)}>
            {groupBySC ? "ON" : "OFF"}
          </button>
        </div>
        <div className={styles.ctl}>
          <span className={styles["ctl-lbl"]}>Category sizing</span>
          <div className={styles["chip-row"]}>
            <button
              className={`${styles.chip} ${normalizeCats ? styles.active : ""}`}
              onClick={() => setNormalizeCats(true)}
              title="Each category gets equal area, so smaller categories like GL and NoCP are readable">
              Equal
            </button>
            <button
              className={`${styles.chip} ${!normalizeCats ? styles.active : ""}`}
              onClick={() => setNormalizeCats(false)}
              title="True proportional sizing — reflects platform composition (BG/BL dominate)">
              Proportional
            </button>
          </div>
        </div>

        <div className={styles.legend}>
          {meta.semantic_classes.map((sc) => (
            <span key={sc} className={styles["lg-item"]}>
              <span className={styles["lg-sw"]} style={{ background: meta.palette[sc] }} />
              <span className={styles["lg-lbl"]}>{sc}</span>
            </span>
          ))}
        </div>
      </div>

      <div className={styles["tm-stage"]} ref={wrapRef}>
        <svg ref={svgRef} className={styles["tm-svg"]} />
        <div className={styles.tip} />
      </div>
    </div>
  );
}
