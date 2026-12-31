import {
  Activity,
  CheckCircle2,
  FileDown,
  Lock,
  Pill,
  Radio,
  RefreshCw,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AdminStats } from '../types';

interface PingResult {
  service: string;
  status: 'online' | 'degraded' | 'offline';
  latencyMs: number;
  note: string;
}

interface DirectoryUser {
  id: string;
  email: string;
  full_name: string | null;
  role: string;
  preferred_language: string;
  city_name: string | null;
  classified_subtype: string | null;
  created_at: string;
}

interface LiveEventRow {
  id: string;
  event_type: string;
  user_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

const LANG_COLORS = ['#4f46e5', '#14b8a6', '#0ea5e9', '#f59e0b', '#ec4899'];

const EVENT_BADGE: Record<string, string> = {
  login: 'bg-emerald-50 text-emerald-700',
  daily_log: 'bg-sky-50 text-sky-700',
  attack_logged: 'bg-rose-50 text-rose-700',
  drug_check: 'bg-amber-50 text-amber-800',
  pdf_export: 'bg-indigo-50 text-indigo-700',
  classification_run: 'bg-purple-50 text-purple-700',
  language_switch: 'bg-teal-50 text-teal-700',
};

export function AdminPage() {
  const { t } = useTranslation();
  const { user, isDemoMode, fetchAdminStats, recentEvents } = useApp();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [directory, setDirectory] = useState<DirectoryUser[]>([]);
  const [liveEvents, setLiveEvents] = useState<LiveEventRow[]>([]);
  const [realtimeStatus, setRealtimeStatus] = useState<'connected' | 'connecting' | 'demo'>(
    isDemoMode ? 'demo' : 'connecting'
  );
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [pings, setPings] = useState<PingResult[]>([]);
  const [pinging, setPinging] = useState(false);

  const loadAllAdminData = useCallback(async () => {
    const nextStats = await fetchAdminStats();
    setStats(nextStats);
    setLastUpdated(new Date().toLocaleTimeString());

    if (supabase && !isDemoMode) {
      const [profRes, evRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, email, full_name, role, preferred_language, city_name, classified_subtype, created_at')
          .order('created_at', { ascending: false })
          .limit(50),
        supabase
          .from('app_events')
          .select('id, event_type, user_id, metadata, created_at')
          .order('created_at', { ascending: false })
          .limit(20),
      ]);
      if (profRes.data) setDirectory(profRes.data as DirectoryUser[]);
      if (evRes.data) setLiveEvents(evRes.data as LiveEventRow[]);
    } else {
      setLiveEvents(
        recentEvents.slice(0, 12).map((e, i) => ({
          id: `demo-ev-${i}`,
          event_type: e.type,
          user_id: user?.id ?? null,
          metadata: e.meta ?? {},
          created_at: e.at,
        }))
      );
    }
  }, [fetchAdminStats, isDemoMode, recentEvents, user?.id]);

  const runPings = useCallback(async () => {
    setPinging(true);
    const results: PingResult[] = [];

    // 1. Supabase
    const t0 = performance.now();
    if (isSupabaseConfigured && supabase) {
      try {
        const { error } = await supabase.from('profiles').select('id', { count: 'exact', head: true });
        results.push({
          service: 'Supabase DB',
          status: error ? 'degraded' : 'online',
          latencyMs: Math.round(performance.now() - t0),
          note: error ? error.message : 'Connected with RLS + Realtime',
        });
      } catch {
        results.push({ service: 'Supabase DB', status: 'offline', latencyMs: 0, note: 'Unreachable' });
      }
    } else {
      results.push({
        service: 'Supabase DB',
        status: 'degraded',
        latencyMs: 0,
        note: 'Demo Mode (set VITE_SUPABASE_URL)',
      });
    }

    // 2. Open-Meteo
    const t1 = performance.now();
    try {
      const res = await fetch(
        'https://api.open-meteo.com/v1/forecast?latitude=13.0827&longitude=80.2707&current=temperature_2m'
      );
      results.push({
        service: 'Open-Meteo API',
        status: res.ok ? 'online' : 'degraded',
        latencyMs: Math.round(performance.now() - t1),
        note: res.ok ? 'Free weather & pressure live' : `HTTP ${res.status}`,
      });
    } catch {
      results.push({ service: 'Open-Meteo API', status: 'offline', latencyMs: 0, note: 'Timeout / CORS' });
    }

    // 3. openFDA
    const t2 = performance.now();
    try {
      const res = await fetch('https://api.fda.gov/drug/label.json?limit=1');
      results.push({
        service: 'openFDA API',
        status: res.ok ? 'online' : 'degraded',
        latencyMs: Math.round(performance.now() - t2),
        note: res.ok ? 'Drug label endpoint healthy' : `HTTP ${res.status}`,
      });
    } catch {
      results.push({
        service: 'openFDA API',
        status: 'offline',
        latencyMs: 0,
        note: 'Using local JSON fallback',
      });
    }

    // 4. FastAPI ML endpoint (Render)
    const t3 = performance.now();
    const mlUrl = import.meta.env.VITE_ML_API_URL || 'https://migraine-wgak.onrender.com';
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 10000);
      const res = await fetch(`${mlUrl}/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      results.push({
        service: 'FastAPI ML (Render)',
        status: res.ok ? 'online' : 'degraded',
        latencyMs: Math.round(performance.now() - t3),
        note: res.ok ? 'Soft Ensemble live on Render' : `HTTP ${res.status}`,
      });
    } catch {
      results.push({
        service: 'FastAPI ML (Render)',
        status: 'degraded',
        latencyMs: 0,
        note: 'Sleeping/offline — local JS fallback active',
      });
    }

    setPings(results);
    setPinging(false);
  }, []);

  // Initial load + pings
  useEffect(() => {
    if (user?.role === 'admin') {
      loadAllAdminData();
      runPings();
    }
  }, [user, loadAllAdminData, runPings]);

  // Supabase Realtime subscription + 30s fallback refresh
  useEffect(() => {
    if (user?.role !== 'admin') return;

    const interval = setInterval(() => {
      loadAllAdminData();
    }, 30000);

    if (!supabase || isDemoMode) {
      setRealtimeStatus('demo');
      return () => clearInterval(interval);
    }

    setRealtimeStatus('connecting');
    const channel = supabase
      .channel('admin-realtime-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_events' }, () => {
        loadAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => {
        loadAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'migraine_attacks' }, () => {
        loadAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_logs' }, () => {
        loadAllAdminData();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'medication_logs' }, () => {
        loadAllAdminData();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRealtimeStatus('connected');
      });

    return () => {
      clearInterval(interval);
      supabase?.removeChannel(channel);
    };
  }, [user, isDemoMode, loadAllAdminData]);

  if (user?.role !== 'admin') {
    return (
      <div className="card p-12 text-center space-y-3 max-w-lg mx-auto my-12">
        <Lock className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">Access Restricted</h2>
        <p className="text-sm text-slate-500">{t('admin.accessDenied')}</p>
      </div>
    );
  }

  const kpis = [
    { label: t('admin.totalUsers'), value: stats?.total_users ?? '—', icon: Users, color: 'text-indigo-600' },
    { label: t('admin.dau'), value: stats?.dau ?? '—', icon: Activity, color: 'text-emerald-600' },
    { label: t('admin.mau'), value: stats?.mau ?? '—', icon: ShieldCheck, color: 'text-teal-600' },
    { label: t('admin.attacksLogged'), value: stats?.attacks_logged ?? '—', icon: Activity, color: 'text-rose-600' },
    { label: t('admin.drugChecks'), value: stats?.drug_checks ?? '—', icon: Pill, color: 'text-amber-600' },
    { label: t('admin.pdfExports'), value: stats?.pdf_exports ?? '—', icon: FileDown, color: 'text-sky-600' },
  ];

  const userNameMap = new Map(directory.map((u) => [u.id, u.full_name || u.email]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {t('admin.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {t('admin.subtitle')}
            {lastUpdated && <span className="ml-2 text-xs text-slate-400">· Updated {lastUpdated}</span>}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <span
            className={`badge ${
              realtimeStatus === 'connected'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : realtimeStatus === 'connecting'
                  ? 'bg-sky-50 text-sky-700 border border-sky-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
            }`}
          >
            <Radio
              className={`w-3.5 h-3.5 ${realtimeStatus === 'connected' ? 'animate-pulse text-emerald-600' : ''}`}
            />
            {realtimeStatus === 'connected'
              ? 'REALTIME LIVE'
              : realtimeStatus === 'connecting'
                ? 'Connecting…'
                : 'Demo Mode'}
          </span>

          <button
            onClick={() => {
              loadAllAdminData();
              runPings();
            }}
            disabled={pinging}
            className="btn-secondary py-2"
          >
            <RefreshCw className={`w-4 h-4 ${pinging ? 'animate-spin' : ''}`} />
            {t('admin.refreshPings')}
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpis.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {label}
              </span>
              <Icon className={`w-4 h-4 ${color}`} />
            </div>
            <div className="text-2xl font-extrabold text-slate-900">{value}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="card p-6 lg:col-span-2 space-y-4">
          <h2 className="text-base font-bold text-slate-900">{t('admin.activityChart')}</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats?.daily_activity ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="active_users"
                  name="Active Users"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="attacks"
                  name="Attacks Logged"
                  stroke="#e11d48"
                  strokeWidth={2}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">{t('admin.languageChart')}</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.languages ?? []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="language" tick={{ fontSize: 12, fontWeight: 600 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" name="Users" radius={[6, 6, 0, 0]}>
                  {(stats?.languages ?? []).map((_, idx) => (
                    <Cell key={idx} fill={LANG_COLORS[idx % LANG_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Live Event Feed + Tester Directory */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Live Activity Feed</h2>
            <span className="text-xs text-slate-400">Latest {liveEvents.length} events</span>
          </div>
          {liveEvents.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              Waiting for user events (logins, classifications, drug checks, PDF exports)…
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {liveEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`badge py-0.5 ${
                          EVENT_BADGE[ev.event_type] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {ev.event_type}
                      </span>
                      <span className="font-semibold text-slate-700 truncate">
                        {ev.user_id ? userNameMap.get(ev.user_id) || `${ev.user_id.slice(0, 8)}…` : 'anon'}
                      </span>
                    </div>
                  </div>
                  <span className="text-slate-400 whitespace-nowrap font-mono">
                    {new Date(ev.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Tester Directory</h2>
            <span className="text-xs text-slate-400">{directory.length} profiles loaded</span>
          </div>
          {directory.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              {isDemoMode
                ? 'Connect Supabase to see real friend sign-ups in real time.'
                : 'No profiles loaded yet.'}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-80 overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr className="text-left uppercase tracking-wider text-slate-400 border-b border-slate-200">
                    <th className="pb-2 pr-3">User</th>
                    <th className="pb-2 pr-2">Lang</th>
                    <th className="pb-2 pr-2">City</th>
                    <th className="pb-2">Subtype</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {directory.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2 pr-3">
                        <div className="font-semibold text-slate-800">
                          {u.full_name || u.email}
                          {u.role === 'admin' && (
                            <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700">
                              ADMIN
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-2 pr-2 uppercase font-semibold text-slate-600">
                        {u.preferred_language}
                      </td>
                      <td className="py-2 pr-2 text-slate-600">{u.city_name || '-'}</td>
                      <td className="py-2 text-slate-600 truncate max-w-[140px]">
                        {u.classified_subtype || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Live API Health Pings */}
      <div className="card p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">{t('admin.apiHealth')}</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {pings.map((p) => (
            <div key={p.service} className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-slate-900">{p.service}</span>
                {p.status === 'online' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                ) : p.status === 'degraded' ? (
                  <Activity className="w-5 h-5 text-amber-500" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-500" />
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span
                  className={`font-semibold capitalize ${
                    p.status === 'online'
                      ? 'text-emerald-700'
                      : p.status === 'degraded'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                  }`}
                >
                  {p.status}
                </span>
                <span className="text-slate-500 font-mono">
                  {p.latencyMs > 0 ? `${p.latencyMs} ms` : '—'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">{p.note}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
