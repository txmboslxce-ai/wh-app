import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Markdown from './Markdown';

export const BRIEF_TEMPLATE = `## The role and why it's open


## Must-haves


## Nice-to-haves


## Pay, package and location


## Client's interview process


## Selling points


## Likely objections


## Target companies and where to look


## Ruled out and why
`;

// A job order or a lead: both carry a brief and a job description in the same fields.
export type DocTable = 'job_orders' | 'leads';
type Doc = { id: string; role: string; full_brief: string | null; jd_text: string | null; jd_file_path: string | null; jd_file_name: string | null };

function Shell({ title, sub, onClose, children }: { title: string; sub: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <>
      <button className="scrim" aria-label={`Close ${title}`} onClick={onClose} />
      <aside className="panel wide" aria-label={title}>
        <div className="between">
          <div><h2>{title}</h2><div className="tiny muted">{sub}</div></div>
          <button className="btn-link" onClick={onClose}>Close</button>
        </div>
        {children}
      </aside>
    </>
  );
}

/** A text field shown as formatted text, with Edit, Save and Cancel. */
function EditableText({ value, empty, startWith, onSave }: { value: string | null; empty: string; startWith?: string; onSave: (v: string | null) => Promise<string | null> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setSaving(true);
    const err = await onSave(draft.trim() ? draft : null);
    setSaving(false);
    if (err) setError(err); else setEditing(false);
  }
  if (editing) return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
      <textarea className="input" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} style={{ flex: 1, minHeight: 420, resize: 'vertical', lineHeight: 1.5 }}
        onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') save(); }} />
      <div className="tiny muted">Use ## for headings and - for bullets.</div>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
        <button className="btn-ghost" onClick={() => setEditing(false)}>Cancel</button>
        <button className="btn" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
      </div>
      {error && <div className="error">{error}</div>}
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn-ghost" onClick={() => { setDraft(value || startWith || ''); setEditing(true); setError(''); }}>{value ? 'Edit' : 'Start'}</button>
      </div>
      {value ? <div className="card" style={{ padding: '14px 18px' }}><Markdown text={value} /></div> : <div className="empty">{empty}</div>}
    </div>
  );
}

export function BriefBody({ table, doc, onSaved }: { table: DocTable; doc: Doc; onSaved: () => void }) {
  return (
    <EditableText value={doc.full_brief} startWith={BRIEF_TEMPLATE}
      empty={table === 'leads'
        ? 'No brief yet. Optional: start one when the client gives you detail, or ask Claude to draft it.'
        : 'No brief yet. Start one from the template, or ask Claude to draft it from the JD and intake call.'}
      onSave={async (v) => { const { error } = await supabase.from(table).update({ full_brief: v }).eq('id', doc.id); if (!error) onSaved(); return error?.message || null; }} />
  );
}

export function JdBody({ table, doc, onSaved }: { table: DocTable; doc: Doc; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function upload(file: File) {
    setBusy(true); setError('');
    const path = `${table === 'leads' ? 'leads/' : ''}${doc.id}/${Date.now()}-${file.name.replace(/[^\w.\- ]+/g, '')}`;
    const { error: e1 } = await supabase.storage.from('job-files').upload(path, file);
    if (e1) { setBusy(false); setError(e1.message); return; }
    if (doc.jd_file_path) await supabase.storage.from('job-files').remove([doc.jd_file_path]);
    const { error: e2 } = await supabase.from(table).update({ jd_file_path: path, jd_file_name: file.name }).eq('id', doc.id);
    setBusy(false);
    if (e2) setError(e2.message); else onSaved();
  }
  async function open() {
    if (!doc.jd_file_path) return;
    const { data, error } = await supabase.storage.from('job-files').createSignedUrl(doc.jd_file_path, 300);
    if (error) setError(error.message); else window.open(data.signedUrl, '_blank', 'noopener');
  }
  async function removeFile() {
    if (!doc.jd_file_path || !confirm(`Remove ${doc.jd_file_name}?`)) return;
    setBusy(true);
    await supabase.storage.from('job-files').remove([doc.jd_file_path]);
    const { error } = await supabase.from(table).update({ jd_file_path: null, jd_file_name: null }).eq('id', doc.id);
    setBusy(false);
    if (error) setError(error.message); else onSaved();
  }

  return (
    <>
      <section className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {doc.jd_file_path ? <>
          <button className="btn-link strong" onClick={open}>{doc.jd_file_name}</button>
          <span style={{ flex: 1 }} />
          <label className="btn-link small" style={{ cursor: 'pointer' }}>Replace<input type="file" hidden accept=".pdf,.doc,.docx,.txt" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
          <button className="btn-link small" onClick={removeFile} disabled={busy}>Remove</button>
        </> : <>
          <span className="small muted">No file attached.</span>
          <span style={{ flex: 1 }} />
          <label className="btn-ghost" style={{ cursor: 'pointer' }}>{busy ? 'Uploading…' : 'Attach JD'}<input type="file" hidden accept=".pdf,.doc,.docx,.txt" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} /></label>
        </>}
      </section>
      {error && <div className="error">{error}</div>}
      <div className="tiny muted">The text below is what Claude reads, so keep it in step with the file.</div>
      <EditableText value={doc.jd_text} empty="No JD text yet. Paste it in, or ask Claude to add it from the file."
        onSave={async (v) => { const { error } = await supabase.from(table).update({ jd_text: v }).eq('id', doc.id); if (!error) onSaved(); return error?.message || null; }} />
    </>
  );
}

export function BriefPanel({ job, onClose, onSaved }: { job: Doc; onClose: () => void; onSaved: () => void }) {
  return (
    <Shell title="Brief" sub={`${job.role}. Always the current picture; record changes as notes.`} onClose={onClose}>
      <BriefBody table="job_orders" doc={job} onSaved={onSaved} />
    </Shell>
  );
}

export function JdPanel({ job, onClose, onSaved }: { job: Doc; onClose: () => void; onSaved: () => void }) {
  return (
    <Shell title="Job description" sub={job.role} onClose={onClose}>
      <JdBody table="job_orders" doc={job} onSaved={onSaved} />
    </Shell>
  );
}
