import type { ReactNode } from 'react';

// Just enough markdown for briefs: headings, bullet lists, paragraphs and **bold**.
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part);
}

export default function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (list.length) { out.push(<ul key={out.length}>{list.map((l, i) => <li key={i}>{inline(l)}</li>)}</ul>); list = []; }
    if (para.length) { out.push(<p key={out.length}>{inline(para.join(' '))}</p>); para = []; }
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const h = line.match(/^#{1,4}\s+(.*)$/);
    const li = line.match(/^[-*]\s+(.*)$/);
    if (h) { flush(); out.push(<h3 key={out.length}>{inline(h[1])}</h3>); }
    else if (li) { if (para.length) flush(); list.push(li[1]); }
    else if (!line) flush();
    else { if (list.length) flush(); para.push(line); }
  }
  flush();
  return <div className="md">{out}</div>;
}
