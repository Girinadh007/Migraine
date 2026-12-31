import { Brain, CloudRain, Globe, ShieldCheck, Stethoscope, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { SUPPORTED_LANGUAGES } from '../i18n';
import { isSupabaseConfigured } from '../lib/supabase';
import type { LanguageCode } from '../types';

export function LoginPage() {
  const { t } = useTranslation();
  const { language, setLanguage, signInWithGoogle, enterDemo } = useApp();

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-950 via-slate-900 to-teal-950 flex flex-col">
      {/* Top bar with language selector */}
      <div className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2.5 text-white">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-teal-400 flex items-center justify-center shadow-lg">
            <Brain className="w-5 h-5" />
          </div>
          <span className="font-bold text-lg tracking-tight">{t('appName')}</span>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/10 backdrop-blur border border-white/15 text-white">
          <Globe className="w-4 h-4 text-teal-300" />
          <span className="text-xs text-slate-300">{t('login.languageLabel')}:</span>
          <select
            aria-label={t('login.languageLabel')}
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageCode)}
            className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} className="text-slate-900">
                {l.native} ({l.label})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main content */}
      <div className="flex-1 flex items-center justify-center px-6 pb-12">
        <div className="max-w-5xl w-full grid lg:grid-cols-2 gap-10 items-center">
          <div className="text-white space-y-6">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-400/15 text-teal-200 border border-teal-400/30 text-xs font-semibold">
              <Stethoscope className="w-3.5 h-3.5" />
              ICHD-3 Hybrid + Open-Meteo + openFDA
            </span>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              {t('login.title')}
            </h1>
            <p className="text-slate-300 text-base sm:text-lg leading-relaxed max-w-xl">
              {t('login.subtitle')}
            </p>

            <div className="grid sm:grid-cols-2 gap-3 pt-2">
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                <CloudRain className="w-5 h-5 text-sky-300 mb-2" />
                <div className="font-semibold text-sm">Adaptive Weather Forecaster</div>
                <div className="text-xs text-slate-400 mt-1">
                  Barometric pressure Δ6h / Δ24h + PM2.5 + sleep/stress weights.
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white/5 border border-white/10">
                <ShieldCheck className="w-5 h-5 text-emerald-300 mb-2" />
                <div className="font-semibold text-sm">MOH & Red-Flag Guardrails</div>
                <div className="text-xs text-slate-400 mt-1">
                  Detects urgent neurological deficits & 30-day medication overuse.
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-8 shadow-2xl border border-slate-200 space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{t('appName')}</h2>
              <p className="text-sm text-slate-500 mt-1">{t('appTagline')}</p>
            </div>

            {isSupabaseConfigured ? (
              <button
                onClick={signInWithGoogle}
                className="w-full flex items-center justify-center gap-3 px-4 py-3 rounded-xl bg-slate-900 text-white font-semibold text-sm hover:bg-slate-800 transition shadow-sm"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                </svg>
                {t('login.googleBtn')}
              </button>
            ) : (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                {t('login.supabaseNotice')}
              </div>
            )}

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-white px-3 text-xs font-medium text-slate-400">
                  Interactive Preview
                </span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <button
                onClick={() => enterDemo('user')}
                className="btn-secondary w-full py-3"
              >
                <User className="w-4 h-4 text-indigo-600" />
                {t('login.demoUserBtn')}
              </button>
              <button
                onClick={() => enterDemo('admin')}
                className="btn-primary w-full py-3"
              >
                <ShieldCheck className="w-4 h-4" />
                {t('login.demoAdminBtn')}
              </button>
            </div>

            <p className="text-[11px] text-center text-slate-400">
              5 languages supported: English · தமிழ் · తెలుగు · हिन्दी · Español
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
