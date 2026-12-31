import {
  Activity,
  CheckCircle2,
  FileDown,
  Lock,
  Pill,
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

const LANG_COLORS = ['#4f46e5', '#14b8a6', '#0ea5e9', '#f59e0b', '#ec4899'];

export function AdminPage() {
  const { t } = useTranslation();
  const { user, fetchAdminStats } = useApp();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [pings, setPings] = useState<PingResult[]>([]);
  const [pinging, setPinging] = useState(false);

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
          note: error ? error.message : 'Connected with RLS',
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

    // 4. FastAPI ML endpoint
    const t3 = performance.now();
    const mlUrl = import.meta.env.VITE_ML_API_URL || 'http://localhost:8000';
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2500);
      const res = await fetch(`${mlUrl}/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      results.push({
        service: 'FastAPI ML (.pkl)',
        status: res.ok ? 'online' : 'degraded',
        latencyMs: Math.round(performance.now() - t3),
        note: res.ok ? 'Model loaded & serving' : `HTTP ${res.status}`,
      });
    } catch {
      results.push({
        service: 'FastAPI ML (.pkl)',
        status: 'degraded',
        latencyMs: 0,
        note: 'Offline — local JS fallback active',
      });
    }

    setPings(results);
    setPinging(false);
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') {
      fetchAdminStats().then(setStats);
      runPings();
    }
  }, [user, fetchAdminStats, runPings]);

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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {t('admin.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{t('admin.subtitle')}</p>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`badge ${
              stats?.source === 'supabase'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-800'
            }`}
          >
            {stats?.source === 'supabase' ? 'Live Supabase RPC' : 'Seeded Demo Dataset (25 users)'}
          </span>
          <button onClick={runPings} disabled={pinging} className="btn-secondary py-2">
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
