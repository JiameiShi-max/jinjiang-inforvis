"use client";

/**
 * View 1 host page (Next.js App Router · client component).
 *
 * Loads the two pre-processed JSON files from /public/data and mounts
 * <TreemapView/>. The onSelect callback is shown live in a black readout
 * strip — that same payload is what Yuehan's Network view will subscribe to
 * via shared state in the final integrated app.
 */

import { useCallback, useEffect, useState } from "react";
import TreemapView from "../components/TreemapView";
import NetworkView from "../components/NetworkView";
import Sidebar from "../components/Sidebar";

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
    
  // Stable reference so the TreemapView's render effect doesn't re-fire on
  // every parent re-render (e.g. once the network view starts emitting back).
  const handleSelect = useCallback((s) => setSelected(s), []);

  return (
    <main className="page-shell">
      <div className="pre-line">
        Jiamei · View 1 · Treemap · Next.js · drives Yuehan&apos;s network via onSelect()
      </div>

      {err ? (
        <div className="loading">Failed to load data: {err}</div>
      ) : !data ? (
        <div className="loading">Loading data…</div>
      ) : (
        <>
          <TreemapView
            freq={data.freq}
            meta={data.meta}
            selectedTag={selected?.tag || null}
            onSelect={handleSelect}
          />

          <NetworkView
            cooc={data.cooc}
            freq={data.freq}
            meta={data.meta}
            selectedTag={selected?.tag || null}
            onSelect={handleSelect}
          />


          <div className="selected-readout">
            onSelect →&nbsp;
            {selected ? (
              <>
                <b>{selected.tag}</b> · category=<b>{selected.category}</b> · class=
                <b>{selected.semantic_class}</b>
              </>
            ) : (
              <i>click any tag rectangle…</i>
            )}
          </div>
        </>
      )}
    </main>
  );
}
