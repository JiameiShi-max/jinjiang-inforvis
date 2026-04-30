# Jinjiang · View 1 · Treemap (Next.js)

**Author:** Jiamei · **Tech:** Next.js 14 (App Router) + React 18 + D3 v7

This is the View 1 deliverable for the Jinjiang InfoVis project. It mounts a
single component, `<TreemapView />`, that visualises the top-ranked Jinjiang
novels (n ≈ 5000) split into four orientation categories — **BG / BL / GL /
No-CP** — with each category broken down by tags grouped by semantic class.

## Run locally

```bash
cd jiamei/nextapp
npm install
npm run dev
# → http://localhost:3000
```

The data lives as static JSON in `public/data/`, so no API routes are needed.

```bash
npm run build && npm start    # production
npm run lint                  # eslint
```

## File layout

```
nextapp/
├── app/
│   ├── layout.jsx          ← root layout, font preconnects
│   ├── page.jsx            ← loads JSON, mounts <TreemapView>, prints onSelect()
│   └── globals.css         ← page shell + readout styles
├── components/
│   ├── TreemapView.jsx     ← the View 1 component (client, "use client")
│   └── TreemapView.module.css  ← scoped styles
├── public/data/            ← pre-processed JSON (see ../scripts/preprocess.js)
│   ├── tag_freq_by_category.json
│   ├── tag_cooccurrence.json
│   ├── books_by_tag_category.json
│   └── meta.json
├── package.json
├── next.config.mjs
└── jsconfig.json
```

## Component contract

```jsx
<TreemapView
  freq={...}              // { [category]: { [tag]: { count, semantic_class } } }
  meta={...}              // { palette, category_meta, semantic_classes, ... }
  selectedTag={"穿书"}    // optional — outlines the matching cell across categories
  onSelect={(payload) => …}
  width={1200}            // optional
  height={700}            // optional
/>
```

`onSelect` payload — fired on every leaf click, this is the contract Yuehan's
network view subscribes to:

```ts
{ tag: string, category: "言情"|"纯爱"|"百合"|"无CP", semantic_class: string }
```

## Visual encoding

- **area** — tag frequency in that category
- **color** — semantic class (4-way categorical palette in `meta.palette`)
- **header strip** — category short code (BG / BL / GL / NoCP) + EN name + 中文 + tag count + token total
- **inner band** — semantic-class label (toggle off via "Group by class")

## Interactions

- hover → tooltip with EN name, 中文, semantic class, count + share %
- click → emits `onSelect({tag, category, semantic_class})`
- chips: min-count threshold (≥2 / ≥3 / ≥5 / ≥8 / ≥15)
- chips: tile algorithm (Squarified / Binary / Slice·dice)
- toggle: group by semantic class on/off

## Data pipeline

The four JSON files in `public/data/` are produced by
`../scripts/preprocess.js`, which reads the raw novel records and the manual
tag classification in `../scripts/semantic_classes.json`. To regenerate:

```bash
cd ../scripts
node preprocess.js
# outputs land in ../public/data/  →  copy into nextapp/public/data/
```
