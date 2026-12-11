import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import AddDialog from './AddDialog';
import SearchDialog from './SearchDialog';

const LINKS: [string, string][] = [
  ['Today', '/'],
  ['People', '/people'],
  ['Companies', '/companies'],
  ['Job orders', '/job-orders'],
  ['Leads', '/leads'],
  ['MPCs', '/mpcs'],
  ['Reports', '/reports'],
];

export default function Layout({ email }: { email: string }) {
  const [adding, setAdding] = useState(false);
  const [searching, setSearching] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="shell">
      <nav className="nav" aria-label="Main">
        <div className="brand">WH</div>
        <button className="search" onClick={() => setSearching(true)}>
          Search people, notes, tags <kbd>⌘K</kbd>
        </button>
        <button className="add" onClick={() => setAdding(true)}>+ Add</button>
        <div className="links">
          {LINKS.map(([label, to]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
              {label}
            </NavLink>
          ))}
        </div>
        <div className="spacer" />
        <div className="me">
          {email} · <button onClick={() => supabase.auth.signOut().then(() => navigate('/'))}>Sign out</button>
        </div>
      </nav>
      <main className="main">
        <Outlet />
      </main>
      {adding && <AddDialog onClose={() => setAdding(false)} />}
      {searching && <SearchDialog onClose={() => setSearching(false)} />}
    </div>
  );
}
