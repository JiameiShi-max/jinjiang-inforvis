"use client";

/**
 * View II · NetworkView (Next.js client component)
 * ─────────────────────────────────────────────────────────────────────
 * Force-directed graph of tag co-occurrence within a chosen category.
 *
 * Visual encoding:
 *     • node area  = tag frequency (sqrt scale, 7-34px)
 *     • node color = semantic class (4-way categorical, shared with Treemap)
 *     • edge width = co-occurrence count (linear scale, clamped)
 *
 * Interactions:
 *     • hover  → tooltip
 *     • click  → emits { tag, category, semantic_class } via props.onSelect;
 *                clicking the active node clears the selection
 *     • drag   → reposition any node, simulation resumes on release
 *     • UI     → category chips, min co-count slider
 *     • selectedTag prop      → highlight node + direct neighbors
 *     • selectedCategory prop → auto-switch community when Treemap selects a
 *                               tag from a different audience category
 *
 * Implementation notes:
 *     Effect A builds the graph; Effect B applies highlight only. This split
 *     prevents the force simulation from restarting every time the user
 *     clicks a tag — the layout the user has navigated to is preserved.
 *
 * Data contract (loaded by parent, passed in):
 *     cooc : { [category]: [[source_tag, target_tag, count], ...] }
 *     freq : { [category]: { [tag]: { count, semantic_class, en } } }
 *     meta : { palette, category_meta, semantic_classes, ... }
 *
 * @author Yuehan
 */

import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

export default function NetworkView({ cooc, freq, meta, selectedTag, selectedCategory, onSelect }) {
  const svgRef = useRef(null);
  const wrapRef = useRef(null);
  const [community, setCommunity] = useState("言情");
  const [threshold, setThreshold] = useState(10);

  // Refs to persist d3 selections across effects
  const nodeRef = useRef(null);
  const linkRef = useRef(null);
  const linksDataRef = useRef([]);

  // Click handlers are baked into Effect A's closure (which doesn't re-run on
  // selectedTag changes — by design, see effect-split fix). We mirror the
  // current selectedTag into a ref so the toggle check inside click reads the
  // live value rather than the stale build-time value.
  const selectedTagRef = useRef(selectedTag);
  useEffect(() => { selectedTagRef.current = selectedTag; }, [selectedTag]);

  // ─── Auto-switch community when Treemap selects a tag from another category ─
  useEffect(() => {
    if (selectedCategory && selectedCategory !== community) {
      setCommunity(selectedCategory);
    }
  }, [selectedCategory]);

  // ─── Effect A: Build graph (no selectedTag dependency — never re-runs on highlight) ───
  useEffect(() => {
    if (!cooc || !freq || !meta) return;

    const wrap = wrapRef.current;
    const width = wrap.clientWidth || 800;
    // Adaptive height: narrower columns (in side-by-side layout) get taller
    // canvas; wide columns stay shorter. Prevents nodes clumping.
    const height = Math.max(560, Math.min(720, width * 1.05));

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();
    svg.attr("viewBox", `0 0 ${width} ${height}`);

    const rawEdges = cooc[community] || [];

    const links = rawEdges
      .filter(d => d[2] >= threshold)
      .map(d => ({
        source: d[0],
        target: d[1],
        weight: d[2]
      }));

    const tagSet = new Set();
    links.forEach(d => {
      tagSet.add(d.source);
      tagSet.add(d.target);
    });

    if (tagSet.size === 0) {
      svg.append("text")
        .attr("x", width / 2).attr("y", height / 2)
        .attr("text-anchor", "middle")
        .attr("fill", "#4a4540")
        .attr("font-family", "JetBrains Mono, monospace")
        .attr("font-size", 13)
        .text("No edges at this threshold — try lowering the slider");
      nodeRef.current = null;
      linkRef.current = null;
      linksDataRef.current = [];
      return;
    }

    const nodes = Array.from(tagSet).map(tag => {
      const info = freq[community]?.[tag];
      return {
        id: tag,
        value: info?.count || 1,
        semantic_class: info?.semantic_class,
        en: info?.en || tag
      };
    });

    // ─── Radius scale: sqrt mapping for visual area-proportional sizing ─────
    // Counts vary wildly across categories (GL: ~10-100, BG: ~50-1500), so we
    // recompute the domain per render. sqrt keeps area roughly proportional
    // to count while ensuring small nodes stay visible (min 7px) and big
    // nodes don't dominate (max 34px).
    const counts = nodes.map(d => d.value);
    const radiusScale = d3.scaleSqrt()
      .domain([d3.min(counts) || 1, d3.max(counts) || 1])
      .range([7, 34]);
    const radiusOf = d => radiusScale(d.value);

    // ─── Simulation: stronger forces + longer links to spread the graph ────
    const simulation = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id(d => d.id).distance(95))
      .force("charge", d3.forceManyBody().strength(-260))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(d => radiusOf(d) + 4))
      .force("x", d3.forceX(width / 2).strength(0.04))
      .force("y", d3.forceY(height / 2).strength(0.04));

    // ─── Edge widths ───────────────────────────────────────
    const maxW = d3.max(links, d => d.weight) || 1;
    const strokeScale = d3.scaleLinear().domain([threshold, maxW]).range([0.6, 5]).clamp(true);

    // ─── Edges ─────────────────────────────────────────────
    const linkG = svg.append("g").attr("class", "links");
    const link = linkG.selectAll("line")
      .data(links)
      .join("line")
      .attr("stroke", "#c9bfa8")
      .attr("stroke-width", d => strokeScale(d.weight))
      .attr("stroke-opacity", 0.55);

    // ─── Nodes ─────────────────────────────────────────────
    const nodeG = svg.append("g").attr("class", "nodes");
    const node = nodeG.selectAll("circle")
      .data(nodes)
      .join("circle")
      .attr("r", radiusOf)
      .attr("fill", d => meta.palette[d.semantic_class] || "#999")
      .attr("stroke", "#fff")
      .attr("stroke-width", 1.5)
      .style("cursor", "pointer")
      .call(
        d3.drag()
          .on("start", (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x; d.fy = d.y;
          })
          .on("drag", (event, d) => { d.fx = event.x; d.fy = event.y; })
          .on("end", (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null; d.fy = null;
          })
      )
      .on("click", (event, d) => {
        // Toggle: re-clicking the active node clears the selection.
        // Read from ref because this closure was built at graph-render time
        // and the prop value here is stale.
        if (selectedTagRef.current === d.id) {
          onSelect?.(null);
        } else {
          onSelect?.({ tag: d.id, category: community, semantic_class: d.semantic_class });
        }
      });

    // ─── Labels: show top-N by value rather than absolute threshold ────────
    // Absolute thresholds (e.g. value >= 30) starve small categories like GL
    // of any labels at all. Top-N adapts: for any category, the most
    // important nodes get labeled.
    // Typography mirrors Treemap's .tag-en / .tag-zh exactly so the two views
    // read as one design system.
    const TOP_N = 14;
    const labelNodes = [...nodes]
      .sort((a, b) => b.value - a.value)
      .slice(0, TOP_N);

    const labelG = svg.append("g").attr("class", "labels");

    const labelEn = labelG.selectAll("text.l-en")
      .data(labelNodes)
      .join("text")
      .attr("class", "l-en")
      .attr("font-family", "'Source Serif 4', Georgia, serif")
      .attr("font-weight", 700)
      .attr("font-size", 12.5)
      .attr("fill", "#1a1a1a")
      .attr("pointer-events", "none")
      .attr("paint-order", "stroke")
      .attr("stroke", "#f6f1e6")
      .attr("stroke-width", 3.5)
      .text(d => d.en);

    const labelZh = labelG.selectAll("text.l-zh")
      .data(labelNodes)
      .join("text")
      .attr("class", "l-zh")
      .attr("font-family", "'Source Serif 4', Georgia, serif")
      .attr("font-style", "italic")
      .attr("font-size", 11)
      .attr("fill", "#4a4540")
      .attr("pointer-events", "none")
      .attr("paint-order", "stroke")
      .attr("stroke", "#f6f1e6")
      .attr("stroke-width", 3)
      .text(d => d.id);

    // ─── Tooltip ───────────────────────────────────────────
    const tip = d3.select(wrapRef.current).select(".nv-tip");
    node
      .on("mousemove", (event, d) => {
        const info = freq[community]?.[d.id];
        tip.style("display", "block").html(
          `<div style="font-weight:700;font-size:14px">${d.en}</div>` +
          `<div style="font-style:italic;color:#4a4540">${d.id}</div>` +
          `<div style="margin-top:6px;font-size:11px">${d.semantic_class}</div>` +
          `<div style="font-size:11px">${info?.count ?? "?"} novels in ${community}</div>` +
          `<div style="font-size:10px;color:#D94F5C;margin-top:4px;text-transform:uppercase;letter-spacing:.05em">click to filter treemap →</div>`
        );
        const r = wrapRef.current.getBoundingClientRect();
        const x = Math.min(event.clientX - r.left + 14, r.width - 220);
        const y = Math.min(event.clientY - r.top + 14, r.height - 120);
        tip.style("left", x + "px").style("top", y + "px");
      })
      .on("mouseleave", () => tip.style("display", "none"));

    // ─── Tick ──────────────────────────────────────────────
    simulation.on("tick", () => {
      link
        .attr("x1", d => d.source.x)
        .attr("y1", d => d.source.y)
        .attr("x2", d => d.target.x)
        .attr("y2", d => d.target.y);
      node
        .attr("cx", d => d.x)
        .attr("cy", d => d.y);
      labelEn
        .attr("x", d => d.x + radiusOf(d) + 4)
        .attr("y", d => d.y - 1);
      labelZh
        .attr("x", d => d.x + radiusOf(d) + 4)
        .attr("y", d => d.y + 12);
    });

    // Persist for Effect B
    nodeRef.current = node;
    linkRef.current = link;
    linksDataRef.current = links;

    return () => simulation.stop();
  }, [cooc, freq, meta, community, threshold]);

  // ─── Effect B: Highlight only — never rebuilds the graph ───────────────
  useEffect(() => {
    const node = nodeRef.current;
    const link = linkRef.current;
    const links = linksDataRef.current;
    if (!node || !link) return;

    if (selectedTag) {
      const neighbors = new Set([selectedTag]);
      links.forEach(l => {
        const sId = l.source.id ?? l.source;
        const tId = l.target.id ?? l.target;
        if (sId === selectedTag) neighbors.add(tId);
        if (tId === selectedTag) neighbors.add(sId);
      });
      node.attr("opacity", d => neighbors.has(d.id) ? 1 : 0.15);
      link.attr("opacity", d => {
        const sId = d.source.id ?? d.source;
        const tId = d.target.id ?? d.target;
        return (sId === selectedTag || tId === selectedTag) ? 1 : 0.05;
      });
    } else {
      node.attr("opacity", 1);
      link.attr("opacity", 0.55);
    }
  }, [selectedTag]);

  const categories = ["言情", "纯爱", "百合", "无CP"];

  return (
    <div style={{
      background: "#f6f1e6", border: "1px solid #c9bfa8",
      padding: "32px 40px 48px", marginTop: 0, position: "relative"
    }}>
      {/* Header */}
      <div style={{ borderBottom: "1.5px solid #1a1a1a", marginBottom: 24, paddingBottom: 16 }}>
        <span style={{
          fontFamily: "JetBrains Mono, monospace", fontSize: 11,
          letterSpacing: ".18em", textTransform: "uppercase",
          color: "#5B7FB5", display: "block", marginBottom: 6
        }}>View II · What goes with what</span>
        <h2 style={{
          fontFamily: "'Source Serif 4', Georgia, serif", fontWeight: 900,
          fontSize: "clamp(24px, 2.8vw, 38px)", lineHeight: 1.05,
          margin: "4px 0 10px", letterSpacing: "-0.015em"
        }}>Which tropes travel together?</h2>
        <p style={{
          fontFamily: "'Source Serif 4', Georgia, serif", fontSize: 15,
          lineHeight: 1.5, maxWidth: 720, color: "#4a4540", margin: 0
        }}>
          If you're new to web fiction, the fastest way in is to learn the recipe combos.
          Each node is a tag; thicker edges mean two tags appear on the same novel more often.
          Click any node to see what it pairs with — and which novels lean on that combo.
        </p>
      </div>

      {/* Controls */}
      <div style={{
        display: "flex", gap: 28, alignItems: "center", flexWrap: "wrap",
        padding: "12px 14px", marginBottom: 16, background: "#efe8d8",
        border: "1px solid #c9bfa8"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{
            fontFamily: "JetBrains Mono, monospace", fontSize: 10,
            letterSpacing: ".14em", textTransform: "uppercase", color: "#4a4540"
          }}>Category</span>
          <div style={{ display: "flex", gap: 6 }}>
            {categories.map(cat => (
              <button key={cat}
                onClick={() => setCommunity(cat)}
                style={{
                  background: community === cat ? "#1a1a1a" : "transparent",
                  color: community === cat ? "#f6f1e6" : "#1a1a1a",
                  border: "1px solid " + (community === cat ? "#1a1a1a" : "#c9bfa8"),
                  padding: "5px 11px", fontSize: 12, borderRadius: 999,
                  cursor: "pointer", fontFamily: "inherit", transition: "all .15s"
                }}>
                {meta?.category_meta?.[cat]?.short ?? cat}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{
            fontFamily: "JetBrains Mono, monospace", fontSize: 10,
            letterSpacing: ".14em", textTransform: "uppercase", color: "#4a4540"
          }}>Min co-count ≥</span>
          <input
            type="range" min="3" max="100" value={threshold}
            onChange={e => setThreshold(+e.target.value)}
            style={{ width: 120 }}
          />
          <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: 12, minWidth: 28 }}>
            {threshold}
          </span>
        </div>

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginLeft: "auto" }}>
          {meta?.semantic_classes?.map(sc => (
            <span key={sc} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <span style={{
                width: 12, height: 12, display: "inline-block",
                background: meta.palette[sc], border: ".5px solid rgba(0,0,0,.15)"
              }} />
              <span style={{ fontFamily: "JetBrains Mono, monospace", fontSize: 10.5, letterSpacing: ".08em" }}>
                {sc}
              </span>
            </span>
          ))}
        </div>
      </div>

      {/* SVG stage — adaptive height based on container width */}
      <div ref={wrapRef} style={{
        position: "relative", border: "1px solid #1a1a1a",
        background: "#f6f1e6",
        aspectRatio: "1 / 1.05",
        maxHeight: 720, minHeight: 560
      }}>
        <svg ref={svgRef} style={{ width: "100%", height: "100%", display: "block" }} />
        <div className="nv-tip" style={{
          position: "absolute", display: "none", zIndex: 30, pointerEvents: "none",
          background: "#fff", border: "1px solid #1a1a1a", padding: "10px 14px",
          minWidth: 180, maxWidth: 240, boxShadow: "4px 4px 0 rgba(0,0,0,.08)",
          fontFamily: "JetBrains Mono, monospace"
        }} />
      </div>
    </div>
  );
}