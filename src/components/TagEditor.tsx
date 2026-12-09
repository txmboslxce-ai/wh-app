import { useEffect, useState } from 'react';
import { addTag, allTags, removeTag, type TagTarget } from '../lib/tags';
import type { Tag } from '../lib/types';

export default function TagEditor({ target, tags, onChange, strong }: {
  target: TagTarget; tags: Tag[]; onChange: (tags: Tag[]) => void; strong?: string[];
}) {
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState('');
  const [known, setKnown] = useState<Tag[]>([]);
  const [error, setError] = useState('');

  useEffect(() => { if (adding) allTags().then(setKnown); }, [adding]);

  async function save() {
    const name = value.trim();
    setValue('');
    setAdding(false);
    if (!name || tags.some((t) => t.name.toLowerCase() === name.toLowerCase())) return;
    try {
      const tag = await addTag(target, name);
      onChange([...tags, tag].sort((a, b) => a.name.localeCompare(b.name)));
    } catch (e) { setError((e as Error).message); }
  }
  async function drop(tag: Tag) {
    try {
      await removeTag(target, tag.id);
      onChange(tags.filter((t) => t.id !== tag.id));
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
      {tags.map((t) => (
        <span key={t.id} className={'chip' + (strong?.includes(t.name) ? ' dark' : '')}>
          {t.name}
          <button aria-label={`Remove tag ${t.name}`} onClick={() => drop(t)}>×</button>
        </span>
      ))}
      {adding ? (
        <>
          <input autoFocus list="tag-options" className="select" style={{ minHeight: 28, padding: '2px 8px', width: 150 }}
            value={value} placeholder="Tag name" aria-label="New tag"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setAdding(false); }}
            onBlur={save} />
          <datalist id="tag-options">{known.map((t) => <option key={t.id} value={t.name} />)}</datalist>
        </>
      ) : (
        <button className="btn-link tiny" onClick={() => setAdding(true)}>+ Tag</button>
      )}
      {error && <span className="error">{error}</span>}
    </div>
  );
}
