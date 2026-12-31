import {
  Activity,
  BarChart3,
  BookOpen,
  Brain,
  Globe,
  LogOut,
  Pill,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { SUPPORTED_LANGUAGES } from '../i18n';
import type { LanguageCode } from '../types';

export function Layout() {
  const { t } = useTranslation();
  const { user, language, setLanguage, signOut, isDemoMode } = useApp();

  const navItems = [
    { to: '/', label: t('nav.dashboard'), icon: Activity },
    { to: '/classify', label: t('nav.classify'), icon: Stethoscope },
    { to: '/diary', label: t('nav.diary'), icon: BookOpen },
    { to: '/medications', label: t('nav.medications'), icon: Pill },
    ...(user?.role === 'admin'
      ? [
          { to: '/model', label: t('nav.model'), icon: BarChart3 },
          { to: '/admin', label: t('nav.admin'), icon: ShieldCheck },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <NavLink to="/" className="flex items-center gap-2.5 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-teal-500 flex items-center justify-center text-white shadow-sm">
                <Brain className="w-5 h-5" />
              </div>
              <div className="leading-tight hidden sm:block">
                <div className="font-bold text-slate-900 tracking-tight flex items-center gap-1.5">
                  {t('appName')}
                  {isDemoMode && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      DEMO
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                  ICHD-3 + ML Hybrid
                </div>
              </div>
            </NavLink>

            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map(({ to, label, icon: Icon }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={to === '/'}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 border border-slate-200/80">
              <Globe className="w-4 h-4 text-slate-500" />
              <select
                aria-label="Language selector"
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.native}
                  </option>
                ))}
              </select>
            </div>

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-slate-200">
              <div className="text-right leading-tight">
                <div className="text-xs font-semibold text-slate-800 max-w-[140px] truncate">
                  {user?.full_name}
                </div>
                <div className="text-[10px] uppercase tracking-wider font-bold text-indigo-600">
                  {user?.role}
                </div>
              </div>
              <button
                onClick={signOut}
                title={t('nav.signOut')}
                className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile nav */}
        <div className="lg:hidden border-t border-slate-100 overflow-x-auto px-3 py-1.5 flex items-center gap-1">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                  isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </NavLink>
          ))}
          <button
            onClick={signOut}
            className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t('nav.signOut')}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
