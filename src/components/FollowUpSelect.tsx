import { useState } from 'react';
import { addDays, addWorkingDays, todayISO } from '../lib/dates';

export type FollowUpChoice = 'none' | 'tomorrow' | '1w' | '2w' | 'pick';

export function resolveFollowUp(choice: FollowUpChoice, picked: string): string | null {
  const t = todayISO();
  if (choice === 'tomorrow') return addWorkingDays(t, 1);
  if (choice === '1w') return addDays(t, 7);
  if (choice === '2w') return addDays(t, 14);
  if (choice === 'pick') return picked || null;
  return null;
}

export default function FollowUpSelect({ value, picked, onChange, onPick, label = 'Then follow up' }: {
  value: FollowUpChoice; picked: string; onChange: (v: FollowUpChoice) => void; onPick: (d: string) => void; label?: string;
}) {
  const [id] = useState(() => 'fu' + Math.random().toString(36).slice(2, 8));
  return (
    <>
      <label htmlFor={id} className="sr">{label}</label>
      <select id={id} className="select" value={value} onChange={(e) => onChange(e.target.value as FollowUpChoice)}>
        <option value="none">No follow-up</option>
        <option value="tomorrow">Follow up tomorrow</option>
        <option value="1w">Follow up in 1 week</option>
        <option value="2w">Follow up in 2 weeks</option>
        <option value="pick">Pick a date…</option>
      </select>
      {value === 'pick' && (
        <input type="date" className="select" aria-label="Follow-up date" value={picked} min={todayISO()}
          onChange={(e) => onPick(e.target.value)} />
      )}
    </>
  );
}
