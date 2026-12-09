import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { companyIdFor, companyNames } from '../lib/companies';

type Kind = 'person' | 'company';
type Dup = { id: string; label: string; to: string };

export default function AddDialog({ onClose, initial = 'person' }: { onClose: () => void; initial?: Kind }) {
  const [kind, setKind] = useState<Kind>(initial);
  const [f, setF] = useState({ name: '', title: '', company: '', email: '', linkedin: '', location: '' });
  const [companies, setCompanies] = useState<string[]>([]);
  const [dups, setDups] = useState<Dup[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  useEffect(() => { companyNames().then(setCompanies); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Duplicate check as you type
  useEffect(() => {
    const name = f.name.trim();
    const t = setTimeout(async () => {
      if (kind === 'person') {
        const ors = [];
        if (name.length >= 3) ors.push(`full_name.ilike.%${name.replace(/[%,()]/g, '')}%`);
        if (f.email.trim()) ors.push(`email.ilike.${f.email.trim().replace(/[%,()]/g, '')}`);
        if (f.linkedin.trim()) ors.push(`linkedin.ilike.%${f.linkedin.trim().replace(/^https?:\/\/(www\.)?/, '').replace(/[%,()]/g, '').replace(/\/$/, '')}%`);
        if (!ors.length) return setDups([]);
        const { data } = await supabase.from('people').select('id,full_name,title,company:companies(name)').or(ors.join(',')).limit(5);
        setDups((data || []).map((p: any) => ({ id: p.id, to: `/people/${p.id}`, label: [p.full_name, p.title, p.company?.name].filter(Boolean).join(' · ') })));
      } else {
        if (name.length < 3) return setDups([]);
        const { data } = await supabase.from('companies').select('id,name,location').ilike('name', `%${name.replace(/[%,()]/g, '')}%`).limit(5);
        setDups((data || []).map((c) => ({ id: c.id, to: `/companies/${c.id}`, label: [c.name, c.location].filter(Boolean).join(' · ') })));
      }
    }, 250);
    return () => clearTimeout(t);
  }, [kind, f.name, f.email, f.linkedin]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    if (!f.name.trim()) { setError(kind === 'person' ? 'Add their name.' : 'Add the company name.'); return; }
    setSaving(true); setError('');
    try {
      if (kind === 'person') {
        const company_id = await companyIdFor(f.company);
        const { data, error } = await supabase.from('people').insert({
          full_name: f.name.trim(), title: f.title.trim() || null, company_id,
          email: f.email.trim() || null, linkedin: f.linkedin.trim() || null, location: f.location.trim() || null,
        }).select('id').single();
        if (error) throw error;
        onClose(); navigate(`/people/${data.id}`);
      } else {
        const { data, error } = await supabase.from('companies').insert({
          name: f.name.trim(), location: f.location.trim() || null,
        }).select('id').single();
        if (error) throw error;
        onClose(); navigate(`/companies/${data.id}`);
      }
    } catch (e) { setError((e as Error).message); setSaving(false); }
  }

  return (
    <div className="dialog-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Add">
        <div className="between">
          <h2>Add</h2>
          <div className="row" style={{ gap: 6 }}>
            {(['person', 'company'] as Kind[]).map((k) => (
              <button key={k} className={kind === k ? 'btn' : 'btn-ghost'} onClick={() => { setKind(k); setDups([]); }}>
                {k === 'person' ? 'Person' : 'Company'}
              </button>
            ))}
          </div>
        </div>
        <div className="field"><label htmlFor="a-name">{kind === 'person' ? 'Full name' : 'Company name'}</label>
          <input id="a-name" className="input" autoFocus value={f.name} onChange={set('name')} /></div>
        {kind === 'person' && <>
          <div className="grid2">
            <div className="field"><label htmlFor="a-title">Title</label><input id="a-title" className="input" value={f.title} onChange={set('title')} /></div>
            <div className="field"><label htmlFor="a-co">Company</label>
              <input id="a-co" className="input" list="a-companies" value={f.company} onChange={set('company')} />
              <datalist id="a-companies">{companies.map((c) => <option key={c} value={c} />)}</datalist></div>
          </div>
          <div className="grid2">
            <div className="field"><label htmlFor="a-email">Email</label><input id="a-email" className="input" type="email" value={f.email} onChange={set('email')} /></div>
            <div className="field"><label htmlFor="a-li">LinkedIn</label><input id="a-li" className="input" value={f.linkedin} onChange={set('linkedin')} /></div>
          </div>
        </>}
        <div className="field"><label htmlFor="a-loc">Location</label><input id="a-loc" className="input" value={f.location} onChange={set('location')} /></div>
        {dups.length > 0 && (
          <div className="card" style={{ padding: 10 }}>
            <div className="tiny warn" style={{ marginBottom: 4 }}>Already in WH?</div>
            {dups.map((d) => <Link key={d.id} className="hit small" to={d.to} onClick={onClose}>{d.label}</Link>)}
          </div>
        )}
        {error && <div className="error">{error}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="btn-link" onClick={onClose}>Cancel</button>
          <button className="btn" onClick={save} disabled={saving}>{saving ? 'Adding…' : 'Add'}</button>
        </div>
      </div>
    </div>
  );
}
