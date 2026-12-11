import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { JOB_STATUS_LABEL, PHASES, phaseOf, type Stage } from '../lib/data';
import { companyIdFor, companyNames } from '../lib/companies';
import { fmtDay, isOverdue } from '../lib/dates';
import { tagsOf, type Tag } from '../lib/types';
import Tabs from '../components/Tabs';
import Dialog from '../components/Dialog';
import PersonPicker, { type PickedPerson } from '../components/PersonPicker';

type Row = {
  id: string; role: string; status: string; client_follow_up: string | null; client_follow_up_reason: string | null;
  company: { name: string } | null; contact: { id: string; full_name: string } | null; tags: Tag[]; stages: Record<string, number>;
};
// Counts by phase; Closed is left out of the list view.
const COUNT_STAGES: [string, string][] = PHASES.filter((p) => p.key !== 'closed').map((p) => [p.key, p.label]);

export default function JobOrders() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('open');
  const [tag, setTag] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    supabase.from('job_orders')
      .select('id,role,status,client_follow_up,client_follow_up_reason,company:companies(name),contact:people!job_orders_client_contact_id_fkey(id,full_name),job_order_tags(tag:tags(id,name)),job_order_candidates(stage)')
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setRows(((data || []) as any[]).map((j) => {
          const stages: Record<string, number> = {};
          (j.job_order_candidates || []).forEach((c: any) => { const k = phaseOf(c.stage as Stage); stages[k] = (stages[k] || 0) + 1; });
          return { ...j, tags: tagsOf(j.job_order_tags), stages };
        }));
        setLoading(false);
      });
  }, []);

  const tagNames = useMemo(() => Array.from(new Set(rows.flatMap((r) => r.tags.map((t) => t.name)))).sort(), [rows]);
  const shown = rows.filter((r) => r.status === status && (!tag || r.tags.some((t) => t.name === tag)))
    .sort((a, b) => (a.client_follow_up || '9999').localeCompare(b.client_follow_up || '9999'));

  return (
    <div className="wrap">
      <header className="between"><h1>Job orders</h1><button className="btn" onClick={() => setAdding(true)}>+ Add job order</button></header>
      <Tabs value={status} onChange={setStatus} items={Object.entries(JOB_STATUS_LABEL).map(([k, label]) => ({ key: k, label, count: rows.filter((r) => r.status === k).length }))}
        right={<select aria-label="Filter by tag" className="select bare" value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="">All tags</option>{tagNames.map((t) => <option key={t}>{t}</option>)}</select>} />
      {error && <div className="error">{error}</div>}
      {loading ? <div className="small muted">Loading…</div> : shown.length === 0 ? <div className="empty">No job orders here.</div> : (
        <div className="card table">
          <div className="thead" style={{ alignItems: 'flex-end' }}>
            <span style={{ flex: '1.6 1 0', minWidth: 0 }}>Job order</span><span className="cell-tags">Tags</span>
            {COUNT_STAGES.map(([, l]) => <span key={l} style={{ width: 84, textAlign: 'right' }}>{l}</span>)}
            <span style={{ width: 124 }}>Next follow-up</span>
          </div>
          {shown.map((j) => (
            <div key={j.id} className="trow" style={{ paddingTop: 8, paddingBottom: 8 }}>
              <div style={{ flex: '1.6 1 0', minWidth: 0 }}>
                <div style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}><Link to={`/job-orders/${j.id}`} style={{ fontWeight: 600 }}>{j.role}</Link></div>
                <div className="tiny muted">{j.company?.name}{j.contact && <> · <Link to={`/people/${j.contact.id}`}>{j.contact.full_name}</Link></>}</div>
              </div>
              <div className="cell-tags">{j.tags.map((t) => <span key={t.id} className="chip sm">{t.name}</span>)}</div>
              {COUNT_STAGES.map(([k, l]) => <span key={k} className="small" style={{ width: 84, textAlign: 'right', color: j.stages[k] ? 'var(--ink)' : 'var(--ghost)' }}><span className="m-only faint">{l} </span>{j.stages[k] || 0}</span>)}
              <div style={{ width: 124 }}>
                <div className={'small' + (isOverdue(j.client_follow_up) ? ' warn' : ' strong')}><span className="m-only">Next </span>{j.client_follow_up ? fmtDay(j.client_follow_up) : <span className="faint" style={{ fontWeight: 400 }}>None</span>}</div>
                <div className={'tiny' + (isOverdue(j.client_follow_up) ? ' warn' : ' muted')} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {isOverdue(j.client_follow_up) ? 'Overdue' : j.client_follow_up_reason}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      {adding && <AddJobOrder onClose={() => setAdding(false)} />}
    </div>
  );
}

function AddJobOrder({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ role: '', company: '', location: '', fee: '', salary: '' });
  const [contact, setContact] = useState<PickedPerson | null>(null);
  const [companies, setCompanies] = useState<string[]>([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useEffect(() => { companyNames().then(setCompanies); }, []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function save() {
    if (!f.role.trim()) { setError('Add the role.'); return; }
    try {
      const company_id = await companyIdFor(f.company || contact?.company?.name || '');
      const { data, error } = await supabase.from('job_orders').insert({
        role: f.role.trim(), company_id, location: f.location.trim() || null, fee: f.fee.trim() || null, salary: f.salary.trim() || null, client_contact_id: contact?.id || null,
      }).select('id').single();
      if (error) throw error;
      onClose(); navigate(`/job-orders/${data.id}`);
    } catch (e) { setError((e as Error).message); }
  }

  return (
    <Dialog title="Add job order" onClose={onClose}>
      <div className="field"><label htmlFor="jo-role">Role</label><input id="jo-role" className="input" autoFocus value={f.role} onChange={set('role')} /></div>
      <div className="field"><label>Client contact</label>
        {contact ? <div className="row small"><strong>{contact.full_name}</strong><span className="muted">{contact.company?.name}</span><button className="btn-link" onClick={() => setContact(null)}>Change</button></div>
          : <PersonPicker onPick={(p) => { setContact(p); if (!f.company && p.company) setF({ ...f, company: p.company.name }); }} />}</div>
      <div className="grid2">
        <div className="field"><label htmlFor="jo-co">Company</label><input id="jo-co" className="input" list="jo-companies" value={f.company} onChange={set('company')} />
          <datalist id="jo-companies">{companies.map((c) => <option key={c} value={c} />)}</datalist></div>
        <div className="field"><label htmlFor="jo-loc">Location</label><input id="jo-loc" className="input" value={f.location} onChange={set('location')} /></div>
      </div>
      <div className="grid2">
        <div className="field"><label htmlFor="jo-fee">Fee</label><input id="jo-fee" className="input" placeholder="25% retained" value={f.fee} onChange={set('fee')} /></div>
        <div className="field"><label htmlFor="jo-sal">Salary</label><input id="jo-sal" className="input" placeholder="$190k to $215k" value={f.salary} onChange={set('salary')} /></div>
      </div>
      {error && <div className="error">{error}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn-link" onClick={onClose}>Cancel</button><button className="btn" onClick={save}>Add job order</button></div>
    </Dialog>
  );
}
