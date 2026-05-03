# Jinjiang — What gets read, and how do you write it?

An interactive data-driven storytelling visualization of the top 5,000 ranked
novels on **Jinjiang Literature City** (晋江文学城), the largest Chinese-language
platform for women-oriented web fiction. Built with **Next.js 16** (App Router),
**React 18**, and **D3 7**.

> Final project for **Information Visualization** (Spring 2026)
> Team: **Jiamei** (data preprocessing + View I) + **Yuehan** (Views II & III)

---

## What's in this project

A scrolling editorial layout with three coordinated views, all driven by a
single shared selection state.

```
┌──────────────────────────────────────────────────────────┐
│  HERO                                                    │
│  • headline + framing copy + 4 data-derived findings     │
│  • horizontal bar chart: top 12 most-tagged words        │  ← View 0 (decorative)
│  • stats strip (5,000 / 225 / 4 / 4)                     │
├──────────────────────────────────────────────────────────┤
│  VIEW I · TREEMAP            (full width)                │
│  4 audience categories → semantic class → tag            │
│  area = count, color = semantic class                    │
├──────────────────────────┬───────────────────────────────┤
│  VIEW II · NETWORK  65%  │  VIEW III · SIDEBAR  35%      │
│  force-directed graph    │  top-ranked novels            │
│  nodes = tags            │  for the active selection     │
│  edges = co-occurrences  │                               │
└──────────────────────────┴───────────────────────────────┘
```

**Coordinated, bidirectional linking.** Click any tag in the Treemap → the
Network jumps to that category, dims everything except the selected node and
its direct neighbors, and the Sidebar populates with the top novels carrying
that tag. Click a node in the Network → the Treemap dims everything except the
matching tile (with a marker triangle above it) and the Sidebar updates.
Re-clicking the active tile/node clears the selection.

---

## Run the app

```bash
npm install
npm run dev          # → http://localhost:3000
```

Production build:

```bash
npm run build
npm start
```

Stack: `next ^16.2.4` · `react 18.3.1` · `d3 7.9.0`. No CSS framework, no
external chart library — everything is custom D3 + React.

---

## Project structure

```
.
├── app/
│   ├── page.jsx                  ← shared state, hero section, view layout
│   ├── layout.jsx                ← root layout + font preconnects
│   └── globals.css               ← page shell + global SVG class styles
├── components/
│   ├── TreemapView.jsx           ← View I  (Jiamei)
│   ├── TreemapView.module.css
│   ├── NetworkView.jsx           ← View II (Yuehan)
│   └── Sidebar.jsx               ← View III (Yuehan)
├── public/data/                  ← pre-processed JSON files
│   ├── tag_freq_by_category.json
│   ├── tag_cooccurrence.json
│   ├── books_by_tag_category.json
│   └── meta.json
├── package.json
├── next.config.mjs
└── jsconfig.json
```

---

## Data

### Source

5,000 top-ranked novels scraped from Jinjiang's public ranking pages
(`https://www.jjwxc.net/bookbase.php`) using a Selenium scraper
(`jjwxc_tags_scraper.py`, included in the project files). For each novel we
collected: title, novel ID, author, ranking, content tags, and one-sentence
intro.

### Processing pipeline

1. Parse `category` from each novel's author string (pattern
   `原创-CATEGORY-era-genre-CP_role`). Four categories result:
   - **言情** BG · het. romance (n = 2,642)
   - **纯爱** BL · danmei M/M (n = 2,117)
   - **百合** GL · yuri F/F (n = 132)
   - **无CP** No-CP · gen (n = 101)
2. Tokenize the `tags` column → 225 unique content tags.
3. Manually assign every tag to one of four **semantic classes** —
   `Emotional Tone`, `Plot Mechanism`, `Relationship Type`, `Setting` — and
   provide an English gloss for each tag.
4. Build per-category tag-frequency maps (decorated with semantic class +
   English gloss).
5. Build per-category co-occurrence pair lists, filtered to count ≥ 2.
6. For each `(category, tag)` pair, keep the top-10 most popular novels
   (lowest rank number = most popular) for the Sidebar.

The pipeline runs once and emits four static JSON files under `public/data/`,
which the app fetches on load. No server-side computation at runtime.

### Numbers at a glance

- 5,000 novels · 225 unique tags · 4 categories · 4 semantic classes
- Per-category co-occurrence edges (count ≥ 2):
  - BG (言情): 1,758
  - BL (纯爱): 1,980
  - GL (百合): 211
  - NoCP (无CP): 173
- Top BG tags: 轻松 (1,357), 甜文 (1,173), 情有独钟 (870), 正剧 (739), 爽文 (714)

---

## View I · Treemap

### Hierarchy (3 levels)

```
root
└── category               ← 言情 / 纯爱 / 百合 / 无CP
    └── semantic_class     ← Tone / Plot / Relationship / Setting (toggleable)
        └── tag (leaf)     ← area = count, color = semantic class
```

### Visual encoding

| Channel       | Encodes                                            |
| ------------- | -------------------------------------------------- |
| **Area**      | tag frequency in that category                     |
| **Color hue** | one of four semantic classes (categorical)         |
| **Shade**     | within-parent value rank (darker = more common)    |
| **Header**    | category name + EN label + novels/tags totals      |

### Interactions

- **Hover** → tooltip with English name, Chinese name, semantic-class swatch,
  count, and `% of category`
- **Click** → fires `onSelect({ tag, category, semantic_class })` → drives the
  Network and Sidebar; clicking the active tile clears the selection
- **`selectedTag` prop** → applies a strong-highlight overlay: every other cell
  is dimmed (same-class cells stay at 18% opacity for soft "related" cue),
  selected cell gets a 4px ink stroke, and a small marker triangle is dropped
  above the cell so it's locatable even when small
- **Min-count chips** (≥ 2 / 3 / 5 / 8 / 15) — filter long-tail tags
- **Layout chips** (Squarified / Binary / Slice·dice) — switch tiling algorithm
- **Group-by-class toggle** — show/hide the inner semantic-class band
- **Category sizing** — `Equal` (each category gets equal area, so GL/NoCP are
  readable) vs `Proportional` (true counts, communicates platform composition)

---

## View II · Network

Force-directed graph of tag co-occurrence within the active category.

### Visual encoding

| Channel        | Encodes                            |
| -------------- | ---------------------------------- |
| **Node area**  | tag frequency (sqrt scale, 7-34px) |
| **Node color** | semantic class (categorical)       |
| **Edge width** | co-occurrence count                |

### Interactions

- **Hover** → tooltip with English name, Chinese name, class, count
- **Click** → fires `onSelect(...)` → highlights matching Treemap tile and
  populates Sidebar; click again to clear
- **`selectedTag` prop** → highlights the selected node and its direct
  neighbors; everything else fades to 15% opacity. The force simulation does
  **not** restart — highlight is a separate effect from graph construction
- **`selectedCategory` prop** → auto-switches the displayed community when the
  Treemap selects a tag from a different category
- **Category chips** (BG / BL / GL / NoCP) — manually switch community
- **Min co-count slider** (3-100) — filter weak edges
- **Drag** — reposition any node; simulation resumes on release

### Implementation notes

- **Effect A / Effect B split.** The graph is built in one effect that depends
  only on `[cooc, freq, meta, community, threshold]`. Highlight runs in a
  separate effect that depends only on `[selectedTag]`. This way, clicking a
  tag never restarts the force simulation — the user keeps the layout they've
  navigated to.
- **`selectedTagRef` for click handlers.** Because click handlers are baked
  into Effect A's closure (which doesn't re-run on `selectedTag` change), we
  mirror the live value into a ref so the toggle check (re-click to clear)
  reads the current selection rather than the stale build-time value.
- **Top-N labels** instead of an absolute threshold, so small categories
  (GL / NoCP) still get labels.

---

## View III · Sidebar

The detail panel. Subscribes to the same `selected` state as the other two
views and shows up to 10 top-ranked novels for the active `(category, tag)`
pair, with rank number, title, and a truncated one-sentence intro.

Empty state explains how to populate it ("Click anywhere in the treemap or
network to pull up the top-ranked novels in that pocket"). Selected state
shows English + Chinese tag name, semantic-class swatch, category short name,
and novel count.

---

## How the views are coordinated

A single `selected = { tag, category, semantic_class } | null` state lives in
`app/page.jsx`. All three views read from it; clicking in any view writes to
it.

```
Treemap  ──onSelect──▶  selected (page.jsx)  ──selectedTag/Category──▶  Network
                              │                                            │
                              └──────────────────────────────────────▶  Sidebar
Network  ──onSelect──▶  selected               ──selectedTag────────▶  Treemap (highlight)
```

- Click a tag in **Treemap** → Network auto-switches category, highlights node
  + neighbors; Sidebar populates.
- Click a node in **Network** → Treemap dims all but the matching tile (with
  marker triangle); Sidebar populates.
- All three panels stay in lockstep through one piece of state.

---

## Design system

Magazine-style editorial aesthetic — warm paper background, deep ink text,
accent colors mapped to semantic classes throughout (Hero callouts, Treemap
cells, Network nodes, Sidebar pills).

| Token              | Value                              |
| ------------------ | ---------------------------------- |
| Paper bg           | `#e8e2d0` (page) / `#f6f1e6` (panels) |
| Ink                | `#1a1a1a`                          |
| Muted ink          | `#4a4540`                          |
| Border / divider   | `#c9bfa8`                          |
| Emotional Tone     | `#D94F5C`                          |
| Plot Mechanism     | `#5B7FB5`                          |
| Relationship Type  | `#C48B3F`                          |
| Setting            | `#6B8E5A`                          |

Typography: **Source Serif 4** (display), **Inter Tight** (UI),
**JetBrains Mono** (labels), **Noto Serif SC** (CJK).

---

## Course requirements checklist

| Requirement                                       | Where               |
| ------------------------------------------------- | ------------------- |
| Use D3 + React + Next.js                          | All views           |
| ≥ 2 distinct views (team of 2)                    | 3 views (bar / treemap / node-link) |
| ≥ 1 view from {geo-map, node-link, treemap}       | Treemap **and** node-link |
| Tooltips on hover                                 | Treemap, Network    |
| ≥ 1 UI control (filter / dropdown / slider / etc.)| 6 controls (chips, range slider, toggles, drag, click) |
| Coordinated views with linked interactions        | Bidirectional, three-way |
