import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { configured, supabase } from './lib/supabase';
import Layout from './components/Layout';
import Login from './pages/Login';
import People from './pages/People';
import Person from './pages/Person';
import Soon from './pages/Soon';
import Today from './pages/Today';
import Companies from './pages/Companies';
import Company from './pages/Company';
import Leads from './pages/Leads';
import JobOrders from './pages/JobOrders';
import JobOrder from './pages/JobOrder';
import Mpcs from './pages/Mpcs';
import Reports from './pages/Reports';

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configured) return <div className="wrap" style={{ padding: 32 }}><div className="error">Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.</div></div>;
  if (session === undefined) return null;
  if (!session) return <Login />;

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout email={session.user.email || ''} />}>
          <Route path="/" element={<Today />} />
          <Route path="/people" element={<People />} />
          <Route path="/people/:id" element={<Person />} />
          <Route path="/companies" element={<Companies />} />
          <Route path="/companies/:id" element={<Company />} />
          <Route path="/leads" element={<Leads />} />
          <Route path="/mpcs" element={<Mpcs />} />
          <Route path="/job-orders" element={<JobOrders />} />
          <Route path="/job-orders/:id" element={<JobOrder />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="*" element={<Soon title="Not found" />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
