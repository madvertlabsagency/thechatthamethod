import { Fragment } from "react";

/**
 * Minimal, safe Markdown renderer for mentor answers (no HTML passthrough → no XSS).
 * Supports paragraphs, **bold**, _italic_, `code`, lists, headings, hr and citation chips [P1].
 */
function inline(text: string, onCite?: (m: string) => React.ReactNode) {
  const parts: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|_[^_]+_|\[[PSB]\d{1,2}\])/g;
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) parts.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) parts.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) parts.push(<code key={k++}>{t.slice(1, -1)}</code>);
    else if (t.startsWith("_")) parts.push(<em key={k++}>{t.slice(1, -1)}</em>);
    else parts.push(onCite ? <Fragment key={k++}>{onCite(t.slice(1, -1))}</Fragment> : t);
    last = m.index! + t.length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function Markdown({ text, onCite }: { text: string; onCite?: (marker: string) => React.ReactNode }) {
  const blocks = text.replace(/\r/g, "").split(/\n{2,}/);
  return (
    <div className="prose-mentor">
      {blocks.map((block, i) => {
        const lines = block.split("\n");
        if (/^---+$/.test(block.trim())) return <hr key={i} />;
        if (lines.every((l) => /^\s*[-*]\s+/.test(l)))
          return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*]\s+/, ""), onCite)}</li>)}</ul>;
        if (lines.every((l) => /^\s*\d+[.)]\s+/.test(l)))
          return <ol key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*\d+[.)]\s+/, ""), onCite)}</li>)}</ol>;
        const h = /^(#{1,4})\s+(.*)$/.exec(lines[0]);
        if (h && lines.length === 1) return <h3 key={i}>{inline(h[2], onCite)}</h3>;
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l.replace(/^#{1,4}\s+/, ""), onCite)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
