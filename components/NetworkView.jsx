"use client";

import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

export default function NetworkView({ cooc, freq, meta, selectedTag, selectedCategory, onSelect }) {
  const svgRef = useRef();
  const wrapRef = useRef();
  const [community, setCommunity] = useState("言情");
  const [threshold, setThreshold] = useState(10);

  // Refs to persist d3 selections across effects
  const nodeRef = useRef(null);
  const linkRef = useRef(null);
  const linksDataRef = useRef([]);

  // ─── P0-3: Auto-switch community when Treemap selects a tag from another category ───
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
    const height = 500;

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
      // Clear refs so Effect B doesn't act on stale selections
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

    // ─── Simulation ────────────────────────────────────────
    const simulation = d3.forceSimulation(nodes)
      .force("link", d3.forceLink(links).id(d => d.id).distance(60))
      .force("charge", d3.forceManyBody().strength(-120))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius(d => Math.sqrt(d.value) / 2 + 3));

    // ─── Weight scale for edge width ───────────────────────
    const maxW = d3.max(links, d => d.weight) || 1;
    const strokeScale = d3.scaleLinear().domain([threshold, maxW]).range([0.5, 4]).clamp(true);

    // ─── Edges ─────────────────────────────────────────────
    const linkG = svg.append("g").attr("class", "links");
    const link = linkG.selectAll("line")
      .data(links)
      .join("line")
      .attr("stroke", "#c9bfa8")
      .attr("stroke-width", d => strokeScale(d.weight))
      .attr("stroke-opacity", 0.6);

    // ─── Nodes ─────────────────────────────────────────────
    const nodeG = svg.append("g").attr("class", "nodes");
    const node = nodeG.selectAll("circle")
      .data(nodes)
      .join("circle")
      .attr("r", d => Math.max(4, Math.log1p(d.value) * 2.5))
      .attr("fill", d => meta.palette[d.semantic_class] || "#999")
      .attr("stroke", "#fff")
      .attr("stroke-width", 1)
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
        onSelect?.({ tag: d.id, category: community, semantic_class: d.semantic_class });
      });

    // ─── Node labels ───────────────────────────────────────
    const label = svg.append("g").attr("class", "labels")
      .selectAll("text")
      .data(nodes.filter(d => d.value >= 30))   // only label bigger nodes
      .join("text")
      .attr("font-size", 9)
      .attr("font-family", "JetBrains Mono, monospace")
      .attr("fill", "#1a1a1a")
      .attr("pointer-events", "none")
      .text(d => d.en);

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
      label
        .attr("x", d => d.x + Math.max(4, Math.log1p(d.value) * 2.5) + 2)
        .attr("y", d => d.y + 3);
    });

    // ─── Persist selections to refs for Effect B ───────────
    nodeRef.current = node;
    linkRef.current = link;
    linksDataRef.current = links;

    return () => simulation.stop();
  }, [cooc, freq, meta, community, threshold]); // ← selectedTag intentionally excluded

  // ─── Effect B: Highlight only — never rebuilds the graph ───────────────────────────
  useEffect(() => {
    const node = nodeRef.current;
    const link = linkRef.current;
    const links = linksDataRef.current;
    if (!node || !link) return;

    if (selectedTag) {
      // Build neighbor set (selected node + its direct neighbors) — P1-4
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
      link.attr("opacity", 0.6);
    }
  }, [selectedTag]);

  const categories = ["言情", "纯爱", "百合", "无CP"];

  return (
    <div style={{
      background: "#f6f1e6", border: "1px solid #c9bfa8",
      padding: "32px 40px 48px", marginTop: 24, position: "relative"
    }}>
      {/* Header */}
      <div style={{ borderBottom: "1.5px solid #1a1a1a", marginBottom: 24, paddingBottom: 16 }}>
        <span style={{
          fontFamily: "JetBrains Mono, monospace", fontSize: 11,
          letterSpacing: ".18em", textTransform: "uppercase",
          color: "#5B7FB5", display: "block", marginBottom: 6
        }}>View II · Network</span>
        <h2 style={{
          fontFamily: "'Source Serif 4', Georgia, serif", fontWeight: 900,
          fontSize: "clamp(24px, 2.8vw, 38px)", lineHeight: 1.05,
          margin: "4px 0 10px", letterSpacing: "-0.015em"
        }}>How do tags co-occur?</h2>
        <p style={{
          fontFamily: "'Source Serif 4', Georgia, serif", fontSize: 15,
          lineHeight: 1.5, maxWidth: 700, color: "#4a4540", margin: 0
        }}>
          Each node is a tag; edges connect tags that appear together on the same novel.
          Node size encodes frequency; color encodes semantic class.
          Click any node to highlight it across both views.
        </p>
      </div>

      {/* Controls */}
      <div style={{
        display: "flex", gap: 28, alignItems: "center", flexWrap: "wrap",
        padding: "12px 14px", marginBottom: 16, background: "#efe8d8",
        border: "1px solid #c9bfa8"
      }}>
        {/* Category chips */}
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

        {/* Threshold slider */}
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

        {/* Legend */}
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

      {/* SVG stage */}
      <div ref={wrapRef} style={{
        position: "relative", border: "1px solid #1a1a1a",
        background: "#f6f1e6", height: 500
      }}>
        <svg ref={svgRef} style={{ width: "100%", height: "100%", display: "block" }} />
        {/* Tooltip */}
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
