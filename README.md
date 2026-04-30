# Jiamei + Yuehan — Data preprocessing + View 1 (Treemap) + View 2 (Network)

This folder contains both views of the final project, built with Next.js 14 (App Router).

```
nextapp/
├── app/
│   ├── page.jsx                       ← shared state (selected tag/category), mounts all views
│   ├── layout.jsx                     ← root layout + font preconnects
│   └── globals.css                    ← page shell + global SVG class styles
├── components/
│   ├── TreemapView.jsx                ← View 1: tag frequency treemap (Jiamei)
│   ├── TreemapView.module.css
│   ├── NetworkView.jsx                ← View 2: tag co-occurrence network (Yuehan)
│   └── Sidebar.jsx                    ← book list panel, driven by shared selection (Yuehan)
├── public/data/                       ← pre-processed JSON files (canonical copies)
│   ├── tag_freq_by_category.json
│   ├── tag_cooc_by_category.json
│   ├── books_by_tag_category.json
│   └── meta.json
├── package.json                       ← next 14.2.15 + react 18 + d3 7
└── next.config.mjs · jsconfig.json · .gitignore
```

## Run the app

```bash
cd nextapp
npm install
npm run dev          # → http://localhost:3000
```

---

## 1. Data preprocessing (Jiamei)

### Pipeline

1. Read **`jjwxc_novels_with_tags.xlsx`** (5,000 ranked novels).
2. Extract `category` from the `author` field — pattern: `原创-CATEGORY-era-genre-CP_role`. The four categories are `言情` (BG het romance, n=2,642), `纯爱` (BL danmei, n=2,117), `百合` (GL yuri, n=132), `无CP` (no romance, n=101).
3. Tokenize the `tags` column → 225 unique tags.
4. Manually map every tag into one of four **semantic classes** (`Emotional Tone`, `Plot Mechanism`, `Relationship Type`, `Setting`) via `scripts/semantic_classes.json`.
5. Build per-category tag frequencies decorated with semantic class.
6. Build per-category co-occurrence pairs, filtered to count ≥ 2.
7. For each (category, tag), keep the top-10 novels (lowest rank = most popular) for the sidebar.

### To re-run preprocessing

```bash
# in the project root
mkdir -p data_raw
cp /path/to/jjwxc_novels_with_tags.xlsx data_raw/
npm install xlsx
node scripts/preprocess.js
```

---

## 2. View 1 — Treemap (Jiamei)

### Hierarchy (3 levels)

```
root
└── category               ← 言情 / 纯爱 / 百合 / 无CP
    └── semantic_class     ← Tone / Plot / Relationship / Setting (toggleable)
        └── tag (leaf)     ← area = count, color = semantic_class
```

### Visual encoding

| channel       | encodes                                       |
|---------------|-----------------------------------------------|
| **area**      | tag frequency in that category                |
| **color hue** | one of four semantic classes (categorical)    |
| **shade**     | within-parent value rank (darker = more common) |
| **header**    | category name + English + tag/token totals    |

### Interactions

- **Hover** any tag → tooltip with English name, Chinese name, class, count
- **Click** any tag → fires `onSelect({ tag, category, semantic_class })` → drives Network view + Sidebar
- **`selectedTag` prop** → highlights the matching cell with a heavy stroke (bidirectional linking from Network)
- **Min-count chips** (≥ 2 / 3 / 5 / 8 / 15) — filter long-tail tags
- **Layout chips** (Squarified / Binary / Slice·dice) — change tiling algorithm
- **Group-by-class toggle** — turn the semantic-class inner band on/off

### Component API

```jsx
<TreemapView
  freq={freqJson}
  meta={metaJson}
  selectedTag={selected?.tag || null}
  onSelect={({ tag, category, semantic_class }) => setSelected({ tag, category })}
  width={1200}
  height={700}
/>
```

---

## 3. View 2 — Network (Yuehan)

Displays tag co-occurrence as a force-directed graph for the selected category. Node size encodes tag frequency; color encodes semantic class; edge width encodes co-occurrence count.

### Interactions

- **Hover** any node → tooltip with English name, Chinese name, class, count
- **Click** any node → fires `onSelect(...)` → updates shared state → highlights Treemap + Sidebar
- **`selectedTag` prop** → highlights the selected node and its direct neighbors (opacity fade on all others); force simulation is **not** restarted
- **`selectedCategory` prop** → auto-switches the displayed community when Treemap selects a tag from a different category
- **Category chips** — manually switch between 言情 / 纯爱 / 百合 / 无CP
- **Min co-count slider** — filter edges below a co-occurrence threshold
- **Drag** any node to reposition it; simulation resumes on release

### Component API

```jsx
<NetworkView
  cooc={coocJson}
  freq={freqJson}
  meta={metaJson}
  selectedTag={selected?.tag || null}
  selectedCategory={selected?.category || null}
  onSelect={({ tag, category, semantic_class }) => setSelected({ tag, category })}
/>
```

---

## 4. Sidebar (Yuehan)

Displays the top-10 most popular novels for the currently selected (category, tag) pair. Updates whenever the shared selection changes from either view.

```jsx
<Sidebar books={booksJson} selected={selected} />
```

---

## 5. Coordinated views — how the linking works

```
Treemap  ──onSelect──▶  shared state (page.jsx)  ──selectedTag/selectedCategory──▶  Network
                                │                                                        │
                                └────────────────────────────────────────────────────▶  Sidebar
Network  ──onSelect──▶  shared state  ──selectedTag──▶  Treemap (reverse highlight)
```

- Clicking a tag in **Treemap** → Network auto-switches to that category and highlights the node + neighbors; Sidebar populates with matching books.
- Clicking a node in **Network** → Treemap highlights the matching cell; Sidebar populates.
- All three panels stay in sync through a single `selected: { tag, category }` state in `page.jsx`.

---

## 6. Numbers at a glance

- 5,000 novels · 225 unique tags · 4 categories · 4 semantic classes
- Per-category co-occurrence edges (count ≥ 2): 言情 1,758 · 纯爱 1,980 · 百合 211 · 无CP 173
- Top BG tags: 轻松 (1,357), 甜文 (1,173), 情有独钟 (870), 正剧 (739), 爽文 (714)
