import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { PERSON_SELECT, toPerson } from '../lib/people';
import { addTag, removeTag } from '../lib/tags';
import { addDays, addWorkingDays, fmtDay, fmtShort, isOverdue, todayISO } from '../lib/dates';
import { KIND_LABEL, type NoteKind, type Person } from '../lib/types';
import Tabs from '../components/Tabs';
import TagEditor from '../components/TagEditor';
import PersonPicker from '../components/PersonPicker';
import { AddLead, type LeadStart } from './Leads';

export const MPC_TAG = 'MPC';

// A candidate being marketed. `active` means they carry the MPC tag now.
type Mpc = Person & { mpc_pitch: string | null; active: boolean };
// One hiring manager a candidate was marketed to: the latest message, and whether any got a reply.
type Send = {
  person: { id: string; full_name: string; title: string | null; company: { name: string } | null };
  kind: NoteKind; occurred_on: string; replied: boolean;
};

const isMpcTag = (name: string) => name.toLowerCase() === MPC_TAG.toLowerCase();
const sentLabel = (sends: Send[]) => {
  const replied = sends.filter((s) => s.replied).length;
  return `${sends.length} ${sends.length === 1 ? 'person' : 'people'}${replied ? ` · ${replied} replied` : ''}`;
};

export default function Mpcs() {
  const [mpcs, setMpcs] = useState<Mpc[]>([]);
  const [sends, setSends] = useState<Record<string, Send[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('active');
  const [adding, setAdding] = useState(false);
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');

  const load = useCallback(async () => {
    const [tg, nt] = await Promise.all([
      supabase.from('tags').select('id,person_tags(person_id)').ilike('name', MPC_TAG).maybeSingle(),
      supabase.from('notes').select('id,kind,occurred_on,connected,about_person_id,person:people!notes_person_id_fkey(id,full_name,title,company:companies(name))')
        .eq('reason', 'mpc').not('about_person_id', 'is', null).order('occurred_on', { ascending: false }).order('created_at', { ascending: false }),
    ]);
    if (nt.error) setError(nt.error.message);
    const active = new Set<string>((((tg.data as any)?.person_tags || []) as any[]).map((r) => r.person_id));
    // Group each candidate's notes by the person they were sent to. Notes arrive newest first.
    const by: Record<string, Send[]> = {};
    ((nt.data || []) as any[]).forEach((n) => {
      if (!n.person) return;
      const list = (by[n.about_person_id] ||= []);
      const seen = list.find((s) => s.person.id === n.person.id);
      if (seen) seen.replied = seen.replied || n.connected;
      else list.push({ person: n.person, kind: n.kind, occurred_on: n.occurred_on, replied: n.connected });
    });
    const ids = Array.from(new Set([...active, ...Object.keys(by)]));
    const pr = ids.length ? await supabase.from('people').select(PERSON_SELECT + ',mpc_pitch').in('id', ids).order('full_name') : { data: [] as any[], error: null };
    if (pr.error) setError(pr.error.message);
    setMpcs(((pr.data || []) as any[]).map((r) => ({ ...toPerson(r), mpc_pitch: r.mpc_pitch, active: active.has(r.id) })));
    setSends(by);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function setDate(personId: string, choice: string) {
    if (!choice) return;
    const d = choice === 'tomorrow' ? addWorkingDays(todayISO(), 1) : addDays(todayISO(), 7);
    const { error } = await supabase.from('people').update({ next_follow_up: d }).eq('id', personId);
    if (error) setError(error.message); else load();
  }

  const shown = mpcs.filter((m) => (tab === 'active' ? m.active : !m.active));
  const current = mpcs.find((m) => m.id === openId);

  return (
    <div className="wrap">
      <header className="between"><h1>MPCs</h1><button className="btn" onClick={() => setAdding(!adding)}>{adding ? 'Done' : '+ Add MPC'}</button></header>
      {adding && <div className="card" style={{ padding: 12 }}>
        <PersonPicker placeholder="Search people to market" exclude={mpcs.filter((m) => m.active).map((m) => m.id)} onPick={async (p) => {
          setAdding(false);
          try { await addTag({ table: 'person_tags', column: 'person_id', id: p.id }, MPC_TAG); await load(); setParams({ open: p.id }); }
          catch (e) { setError((e as Error).message); }
        }} />
      </div>}
      <Tabs value={tab} onChange={setTab} items={[
        { key: 'active', label: 'Marketing', count: mpcs.filter((m) => m.active).length },
        { key: 'past', label: 'Past', count: mpcs.filter((m) => !m.active).length },
      ]} />
      {error && <div className="error">{error}</div>}
      {loading ? <div className="small muted">Loading…</div> : shown.length === 0 ? (
        <div className="empty">{tab === 'active' ? 'Nobody is being marketed. Add a candidate to start a campaign.' : 'No past campaigns.'}</div>
      ) : (
        <div className="card table">
          <div className="thead"><span className="cell-main">Candidate</span><span style={{ width: 150 }}>Marketed to</span><span style={{ width: 100 }}>Last marketed</span><span style={{ width: 130 }}>Next follow-up</span></div>
          {shown.map((m) => {
            const ss = sends[m.id] || [];
            return (
              <div key={m.id} className="trow">
                <div className="cell-main" style={{ whiteSpace: 'normal', minWidth: 0 }}>
                  <div className="row" style={{ gap: '4px 8px', flexWrap: 'wrap' }}>
                    <button onClick={() => setParams({ open: m.id })} style={{ background: 'none', border: 0, padding: 0, fontWeight: 600, color: 'var(--link)', textAlign: 'left' }}>{m.full_name}</button>
                    <span className="small muted">· {[m.title, m.company?.name].filter(Boolean).join(', ')}</span>
                    {m.tags.filter((t) => !isMpcTag(t.name)).map((t) => <span key={t.id} className="chip sm">{t.name}</span>)}
                  </div>
                  {m.mpc_pitch && <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.mpc_pitch}</div>}
                </div>
                <span className="small" style={{ width: 150 }}>{ss.length ? sentLabel(ss) : <span className="warn">Not marketed yet</span>}</span>
                <span className="small" style={{ width: 100 }}><span className="m-only faint">Last </span>{ss.length ? `${fmtShort(ss[0].occurred_on)}, ${KIND_LABEL[ss[0].kind].toLowerCase()}` : <span className="faint">Never</span>}</span>
                <span style={{ width: 130 }}>
                  {m.next_follow_up ? (
                    <span className={'small' + (isOverdue(m.next_follow_up) ? ' warn' : ' strong')}><span className="m-only">Next </span>{fmtDay(m.next_follow_up)}{isOverdue(m.next_follow_up) ? ' · overdue' : ''}</span>
                  ) : m.active ? (
                    <select aria-label="Set a follow-up date" className="select" style={{ borderColor: 'var(--warn)', color: 'var(--warn)', fontWeight: 600 }} value=""
                      onChange={(e) => setDate(m.id, e.target.value)}>
                      <option value="">Set date</option><option value="tomorrow">Tomorrow</option><option value="week">Next week</option>
                    </select>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {!loading && tab === 'active' && <div className="tiny faint">Anyone tagged MPC shows here. Log a note with reason MPC, pick the candidate, and it appears under Marketed to.</div>}
      {current && <MpcPanel mpc={current} sends={sends[current.id] || []} onClose={() => setParams({})} onChanged={load} />}
    </div>
  );
}

function MpcPanel({ mpc, sends, onClose, onChanged }: { mpc: Mpc; sends: Send[]; onClose: () => void; onChanged: () => void }) {
  const [pitch, setPitch] = useState(mpc.mpc_pitch || '');
  const [picking, setPicking] = useState(false);
  const [lead, setLead] = useState<LeadStart | null>(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => { setPitch(mpc.mpc_pitch || ''); }, [mpc.id, mpc.mpc_pitch]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !lead) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, lead]);

  async function setActive(on: boolean) {
    try {
      const target = { table: 'person_tags' as const, column: 'person_id', id: mpc.id };
      const tag = mpc.tags.find((t) => isMpcTag(t.name));
      if (on) await addTag(target, MPC_TAG); else if (tag) await removeTag(target, tag.id);
      onChanged();
    } catch (e) { setError((e as Error).message); }
  }
  async function savePitch() {
    if (pitch === (mpc.mpc_pitch || '')) return;
    const { error } = await supabase.from('people').update({ mpc_pitch: pitch.trim() || null }).eq('id', mpc.id);
    if (error) setError(error.message); else onChanged();
  }

  return (
    <>
      <button className="scrim" aria-label="Close MPC" onClick={onClose} />
      <aside className="panel mid" aria-label="MPC">
        <div className="between">
          <select aria-label="Status" value={mpc.active ? 'on' : 'off'} onChange={(e) => setActive(e.target.value === 'on')}
            style={{ background: 'var(--navy)', color: 'var(--cream)', border: 0, borderRadius: 999, padding: '5px 12px', fontSize: 12, fontWeight: 500, minHeight: 32 }}>
            <option value="on">Marketing</option><option value="off">{mpc.active ? 'Stop marketing' : 'Not marketing'}</option>
          </select>
          <button className="btn-link" aria-label="Close" onClick={onClose} style={{ fontSize: 20 }}>×</button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 style={{ fontSize: 22 }}>{mpc.full_name}</h2>
          <div className="small muted">{[mpc.title, mpc.company?.name].filter(Boolean).join(', ')}{(mpc.title || mpc.company) && ' · '}<Link to={`/people/${mpc.id}`}>Open their page</Link></div>
          <TagEditor target={{ table: 'person_tags', column: 'person_id', id: mpc.id }} tags={mpc.tags} onChange={() => onChanged()} />
        </div>
        <section aria-label="The pitch" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <label htmlFor="pitch" className="tiny muted">The pitch</label>
          <textarea id="pitch" className="input" style={{ minHeight: 96, resize: 'vertical' }} placeholder="The short blurb you send to hiring managers"
            value={pitch} onChange={(e) => setPitch(e.target.value)} onBlur={savePitch} />
        </section>
        <section aria-label="Marketed to" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="between">
            <div className="tiny muted">Marketed to{sends.length > 0 && ` · ${sentLabel(sends)}`}</div>
            <span className={'tiny' + (!mpc.next_follow_up || isOverdue(mpc.next_follow_up) ? ' warn' : ' strong')}>
              {mpc.next_follow_up ? `Next: ${fmtDay(mpc.next_follow_up)}` : 'No follow-up date'}</span>
          </div>
          <div className="card table">
            {sends.length === 0 && <div className="trow tiny muted">Nobody yet. Pick a hiring manager to start.</div>}
            {sends.map((s) => (
              <div key={s.person.id} className="trow" style={{ paddingTop: 6, paddingBottom: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Link to={`/people/${s.person.id}`} style={{ fontWeight: 600 }}>{s.person.full_name}</Link>
                  <div className="tiny muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[s.person.title, s.person.company?.name].filter(Boolean).join(' · ')}</div>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', whiteSpace: 'nowrap' }}>
                  <span className="tiny muted">{KIND_LABEL[s.kind]} {fmtShort(s.occurred_on)}</span>
                  {s.replied && <span className="tiny"><span className="strong">Replied</span> · <button className="btn-link tiny" style={{ color: 'var(--link)', minHeight: 0, padding: 0 }}
                    onClick={() => setLead({ person: s.person, role: mpc.title || '', candidate: { id: mpc.id, specced_on: s.occurred_on } })}>Add lead</button></span>}
                </div>
              </div>
            ))}
            <div style={{ padding: '6px 12px' }}>
              {!mpc.active ? <span className="tiny muted">Set the status to Marketing to send them to more people.</span>
                : picking ? <PersonPicker placeholder="Search for the hiring manager" exclude={[mpc.id]} onPick={(p) => navigate(`/people/${p.id}?mpc=${mpc.id}`)} />
                : <button className="btn-link" onClick={() => setPicking(true)}>+ Market to someone</button>}
            </div>
          </div>
          {picking && <div className="tiny faint">Picking someone opens their page with the log box set to MPC and this candidate.</div>}
        </section>
        {error && <div className="error">{error}</div>}
      </aside>
      {lead && <AddLead start={lead} onClose={() => setLead(null)} onAdded={(id) => navigate(`/leads?open=${id}`)} />}
    </>
  );
}
