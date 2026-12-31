import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CloudRain,
  Droplets,
  Gauge,
  MapPin,
  RefreshCw,
  Sparkles,
  Thermometer,
  Wind,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { computeForecast } from '../lib/forecaster';
import { PRESET_CITIES } from '../lib/openMeteo';

export function DashboardPage() {
  const { t } = useTranslation();
  const {
    user,
    city,
    setCity,
    weather,
    weatherLoading,
    refreshWeather,
    dailyLogs,
    attacks,
    addDailyLog,
  } = useApp();

  const latestLog = dailyLogs[0];
  const [sleep, setSleep] = useState(latestLog?.sleep_hours ?? 6.5);
  const [stress, setStress] = useState(latestLog?.stress_level ?? 5);
  const [hydration, setHydration] = useState(latestLog?.hydration_liters ?? 1.8);
  const [caffeine, setCaffeine] = useState(latestLog?.caffeine_cups ?? 1);
  const [savedToast, setSavedToast] = useState(false);

  const forecast = useMemo(() => {
    if (!weather) return null;
    return computeForecast(
      weather,
      {
        id: 'preview',
        log_date: new Date().toISOString().slice(0, 10),
        sleep_hours: sleep,
        stress_level: stress,
        hydration_liters: hydration,
        caffeine_cups: caffeine,
      },
      dailyLogs,
      attacks,
      user?.classified_subtype
    );
  }, [weather, sleep, stress, hydration, caffeine, dailyLogs, attacks, user?.classified_subtype]);

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    await addDailyLog({
      log_date: new Date().toISOString().slice(0, 10),
      sleep_hours: Number(sleep),
      stress_level: Number(stress),
      hydration_liters: Number(hydration),
      caffeine_cups: Number(caffeine),
      pressure_msl: weather?.pressure_msl,
      pressure_delta_6h: weather?.pressure_delta_6h,
      pressure_delta_24h: weather?.pressure_delta_24h,
      temperature_c: weather?.temperature_c,
      humidity_pct: weather?.humidity_pct,
      pm2_5: weather?.pm2_5,
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2600);
  };

  const riskColor =
    forecast?.risk_level === 'high'
      ? 'text-rose-600'
      : forecast?.risk_level === 'moderate'
        ? 'text-amber-600'
        : 'text-emerald-600';
  const riskBg =
    forecast?.risk_level === 'high'
      ? 'bg-rose-50 border-rose-200 text-rose-800'
      : forecast?.risk_level === 'moderate'
        ? 'bg-amber-50 border-amber-200 text-amber-800'
        : 'bg-emerald-50 border-emerald-200 text-emerald-800';
  const riskStroke =
    forecast?.risk_level === 'high'
      ? '#e11d48'
      : forecast?.risk_level === 'moderate'
        ? '#d97706'
        : '#059669';

  const circumference = 2 * Math.PI * 56;
  const dashOffset = circumference - ((forecast?.risk_score ?? 0) / 100) * circumference;

  return (
    <div className="space-y-6">
      {/* Top hero header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {t('dashboard.greeting')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {user?.classified_subtype ? (
              <>
                Profile subtype:{' '}
                <span className="font-semibold text-indigo-700">{user.classified_subtype}</span>
              </>
            ) : (
              'Classify your symptoms to personalize trigger sensitivity.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm">
            <MapPin className="w-4 h-4 text-indigo-600" />
            <span className="text-xs text-slate-500">{t('dashboard.cityLabel')}:</span>
            <select
              value={city.name}
              onChange={(e) => {
                const found = PRESET_CITIES.find((c) => c.name === e.target.value);
                if (found) setCity(found);
              }}
              className="text-sm font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            >
              {PRESET_CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <button onClick={refreshWeather} className="btn-secondary py-2 px-3" disabled={weatherLoading}>
            <RefreshCw className={`w-4 h-4 ${weatherLoading ? 'animate-spin' : ''}`} />
          </button>

          <Link to="/classify" className="btn-primary py-2">
            {t('dashboard.runClassifier')}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Forecast + Top Triggers */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="card p-6 flex flex-col items-center justify-center text-center">
          <div className="flex items-center gap-2 mb-4">
            <span
              className={`badge ${
                forecast?.mode === 'personalized'
                  ? 'bg-indigo-100 text-indigo-800'
                  : 'bg-sky-100 text-sky-800'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {forecast?.mode === 'personalized'
                ? t('dashboard.personalized')
                : t('dashboard.coldStart')}
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {forecast?.days_logged ?? 0}d logged
            </span>
          </div>

          <div className="relative w-36 h-36 flex items-center justify-center">
            <svg className="w-36 h-36 -rotate-90" viewBox="0 0 140 140">
              <circle cx="70" cy="70" r="56" stroke="#e2e8f0" strokeWidth="12" fill="none" />
              <circle
                cx="70"
                cy="70"
                r="56"
                stroke={riskStroke}
                strokeWidth="12"
                fill="none"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-4xl font-extrabold tracking-tight ${riskColor}`}>
                {forecast?.risk_score ?? '--'}
              </span>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">/ 100</span>
            </div>
          </div>

          <div className={`mt-4 px-3 py-1 rounded-full border text-xs font-bold ${riskBg}`}>
            {forecast?.risk_level === 'high'
              ? t('dashboard.riskHigh')
              : forecast?.risk_level === 'moderate'
                ? t('dashboard.riskModerate')
                : t('dashboard.riskLow')}
          </div>

          <p className="text-xs text-slate-500 mt-3 max-w-[240px]">
            {forecast?.mode === 'personalized'
              ? t('dashboard.personalizedActive')
              : t('dashboard.daysUntil', { count: forecast?.days_until_personalized ?? 14 })}
          </p>
        </div>

        {/* Top 3 Triggers */}
        <div className="card p-6 lg:col-span-2 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              {t('dashboard.topTriggers')}
            </h2>
            <div className="mt-4 space-y-4">
              {forecast?.top_triggers.map((trig) => (
                <div key={trig.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-800">{trig.label}</span>
                    <span className="font-bold text-indigo-700">+{trig.contribution} pts</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-teal-500 transition-all duration-500"
                      style={{ width: `${Math.min(100, Math.max(8, trig.contribution * 2.6))}%` }}
                    />
                  </div>
                  <div className="text-xs text-slate-500">{trig.detail}</div>
                </div>
              ))}
            </div>
          </div>

          {forecast && (
            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap gap-2">
              {Object.entries(forecast.weights_used).map(([k, v]) => (
                <span key={k} className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600">
                  {k}: <strong className="text-slate-900">{Math.round(v * 100)}%</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Open-Meteo Weather & Air Quality */}
      <div className="card p-6 space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <CloudRain className="w-4 h-4 text-sky-600" />
            {t('dashboard.weatherTitle')} — {city.name}
          </h2>
          <span
            className={`badge ${
              weather?.source === 'open-meteo'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-amber-50 text-amber-700'
            }`}
          >
            {weather?.source === 'open-meteo' ? t('common.online') : t('common.offline')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Gauge className="w-3.5 h-3.5 text-indigo-500" />
              {t('dashboard.pressure')}
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1">
              {weather ? `${weather.pressure_msl} hPa` : '--'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500">{t('dashboard.delta6h')}</div>
            <div
              className={`text-lg font-bold mt-1 ${
                (weather?.pressure_delta_6h ?? 0) <= -3 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {weather
                ? `${weather.pressure_delta_6h >= 0 ? '+' : ''}${weather.pressure_delta_6h} hPa`
                : '--'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="text-xs text-slate-500">{t('dashboard.delta24h')}</div>
            <div
              className={`text-lg font-bold mt-1 ${
                (weather?.pressure_delta_24h ?? 0) <= -5 ? 'text-rose-600' : 'text-slate-900'
              }`}
            >
              {weather
                ? `${weather.pressure_delta_24h >= 0 ? '+' : ''}${weather.pressure_delta_24h} hPa`
                : '--'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Thermometer className="w-3.5 h-3.5 text-amber-500" />
              {t('dashboard.temp')}
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1">
              {weather ? `${weather.temperature_c}°C` : '--'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Droplets className="w-3.5 h-3.5 text-sky-500" />
              {t('dashboard.humidity')}
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1">
              {weather ? `${weather.humidity_pct}%` : '--'}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <Wind className="w-3.5 h-3.5 text-teal-500" />
              {t('dashboard.airQuality')}
            </div>
            <div
              className={`text-lg font-bold mt-1 ${
                (weather?.pm2_5 ?? 0) >= 55 ? 'text-amber-600' : 'text-slate-900'
              }`}
            >
              {weather ? `${weather.pm2_5} µg/m³` : '--'}
            </div>
          </div>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={weather?.hourly_pressure ?? []}>
              <defs>
                <linearGradient id="pressGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="pressure"
                name="pressure_msl (hPa)"
                stroke="#4f46e5"
                strokeWidth={2.5}
                fill="url(#pressGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Quick Daily Check-in + Recent Attacks */}
      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveLog} className="card p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">{t('dashboard.quickLogTitle')}</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                {t('dashboard.sleep')}: {sleep}h
              </span>
              <input
                type="range"
                min={2}
                max={12}
                step={0.5}
                value={sleep}
                onChange={(e) => setSleep(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                {t('dashboard.stress')}: {stress}/10
              </span>
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={stress}
                onChange={(e) => setStress(Number(e.target.value))}
                className="w-full accent-rose-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">
                {t('dashboard.hydration')}: {hydration}L
              </span>
              <input
                type="range"
                min={0.5}
                max={4.5}
                step={0.25}
                value={hydration}
                onChange={(e) => setHydration(Number(e.target.value))}
                className="w-full accent-sky-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-600">Caffeine (cups)</span>
              <input
                type="number"
                min={0}
                max={15}
                value={caffeine}
                onChange={(e) => setCaffeine(Number(e.target.value))}
                className="input-field py-2"
              />
            </label>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button type="submit" className="btn-primary">
              {t('dashboard.saveLog')}
            </button>
            {savedToast && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="w-4 h-4" />
                {t('dashboard.savedToast')}
              </span>
            )}
          </div>
        </form>

        <div className="card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">{t('dashboard.recentAttacks')}</h2>
            <Link to="/diary" className="text-xs font-semibold text-indigo-600 hover:underline">
              View all →
            </Link>
          </div>
          <div className="space-y-3">
            {attacks.slice(0, 3).map((atk) => (
              <div
                key={atk.id}
                className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-900 truncate">
                    {atk.ichd3_subtype || atk.ml_subtype}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {atk.started_at.slice(0, 10)} · {atk.duration_hours}h · Intensity {atk.intensity}/3
                  </div>
                </div>
                <span className="badge bg-indigo-50 text-indigo-700 shrink-0">
                  {atk.ichd3_code || 'ICHD-3'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
