"use client";

export default function Sidebar({ books, selected }) {
  if (!selected) {
    return <div style={{ padding: 12 }}>Click a tag…</div>;
  }

  const list =
    books?.[selected.category]?.[selected.tag] || [];

  return (
    <div style={{ padding: 12, overflowY: "auto", height: "100%" }}>
      <h3>{selected.tag}</h3>

      {list.length === 0 ? (
        <div>No books</div>
      ) : (
        list.map((b, i) => (
          <div key={i} style={{ marginBottom: 10 }}>
            <div style={{ fontWeight: "bold" }}>{b.title}</div>
            <div style={{ fontSize: 12 }}>{b.intro}</div>
          </div>
        ))
      )}
    </div>
  );
}