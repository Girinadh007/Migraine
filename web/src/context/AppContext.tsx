import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { buildDemoAdminStats, buildDemoAttacks, buildDemoDailyLogs, buildDemoMeds } from '../data/demoData';
import { fetchOpenMeteoSnapshot, PRESET_CITIES } from '../lib/openMeteo';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  AdminStats,
  CityOption,
  DailyLog,
  LanguageCode,
  MedicationLog,
  MigraineAttack,
  UserProfile,
  WeatherSnapshot,
} from '../types';

interface LocalEvent {
  type: string;
  at: string;
  meta?: Record<string, unknown>;
}

interface AppContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  isDemoMode: boolean;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  city: CityOption;
  setCity: (c: CityOption) => void;
  weather: WeatherSnapshot | null;
  weatherLoading: boolean;
  refreshWeather: () => Promise<void>;
  dailyLogs: DailyLog[];
  attacks: MigraineAttack[];
  meds: MedicationLog[];
  addDailyLog: (log: Omit<DailyLog, 'id'>) => Promise<void>;
  addAttack: (atk: Omit<MigraineAttack, 'id'>) => Promise<void>;
  addMedication: (med: Omit<MedicationLog, 'id'>) => Promise<void>;
  logEvent: (event_type: LocalEvent['type'], metadata?: Record<string, unknown>) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  enterDemo: (role: 'user' | 'admin') => void;
  signOut: () => Promise<void>;
  fetchAdminStats: () => Promise<AdminStats>;
  recentEvents: LocalEvent[];
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const STORAGE_KEY_USER = 'ng_demo_user';
const STORAGE_KEY_LOGS = 'ng_daily_logs';
const STORAGE_KEY_ATTACKS = 'ng_attacks';
const STORAGE_KEY_MEDS = 'ng_meds';
const STORAGE_KEY_EVENTS = 'ng_events';

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();

  const [user, setUser] = useState<UserProfile | null>(() => {
    if (!isSupabaseConfigured) {
      return loadJSON<UserProfile | null>(STORAGE_KEY_USER, null);
    }
    return null;
  });
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(!isSupabaseConfigured);

  const [language, setLanguageState] = useState<LanguageCode>(
    () => (localStorage.getItem('ng_lang') as LanguageCode) || 'en'
  );
  const [city, setCityState] = useState<CityOption>(PRESET_CITIES[0]);
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);

  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>(() =>
    loadJSON<DailyLog[]>(STORAGE_KEY_LOGS, buildDemoDailyLogs())
  );
  const [attacks, setAttacks] = useState<MigraineAttack[]>(() =>
    loadJSON<MigraineAttack[]>(STORAGE_KEY_ATTACKS, buildDemoAttacks())
  );
  const [meds, setMeds] = useState<MedicationLog[]>(() =>
    loadJSON<MedicationLog[]>(STORAGE_KEY_MEDS, buildDemoMeds())
  );
  const [recentEvents, setRecentEvents] = useState<LocalEvent[]>(() =>
    loadJSON<LocalEvent[]>(STORAGE_KEY_EVENTS, [])
  );

  // Sync weather from Open-Meteo whenever city changes
  const refreshWeather = useCallback(async () => {
    setWeatherLoading(true);
    const snap = await fetchOpenMeteoSnapshot(city);
    setWeather(snap);
    setWeatherLoading(false);
  }, [city]);

  useEffect(() => {
    refreshWeather();
  }, [refreshWeather]);

  // Persist demo state to localStorage
  useEffect(() => {
    if (isDemoMode) {
      localStorage.setItem(STORAGE_KEY_LOGS, JSON.stringify(dailyLogs));
      localStorage.setItem(STORAGE_KEY_ATTACKS, JSON.stringify(attacks));
      localStorage.setItem(STORAGE_KEY_MEDS, JSON.stringify(meds));
      localStorage.setItem(STORAGE_KEY_EVENTS, JSON.stringify(recentEvents.slice(0, 60)));
      if (user) localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
    }
  }, [isDemoMode, dailyLogs, attacks, meds, recentEvents, user]);

  // Load Supabase session if configured
  useEffect(() => {
    if (!supabase) return;

    const loadProfileAndData = async (uid: string, email: string, fallbackName: string) => {
      const { data: prof } = await supabase!.from('profiles').select('*').eq('id', uid).maybeSingle();
      if (prof) {
        setUser(prof as UserProfile);
        if (prof.preferred_language) {
          setLanguageState(prof.preferred_language as LanguageCode);
          i18n.changeLanguage(prof.preferred_language);
        }
        const matchedCity = PRESET_CITIES.find((c) => c.name === prof.city_name);
        if (matchedCity) setCityState(matchedCity);
      } else {
        setUser({
          id: uid,
          email,
          full_name: fallbackName,
          role: 'user',
          preferred_language: language,
          city_name: city.name,
          city_lat: city.lat,
          city_lon: city.lon,
        });
      }

      const [logsRes, atkRes, medRes] = await Promise.all([
        supabase!.from('daily_logs').select('*').order('log_date', { ascending: false }).limit(60),
        supabase!.from('migraine_attacks').select('*').order('started_at', { ascending: false }).limit(50),
        supabase!.from('medication_logs').select('*').order('taken_date', { ascending: false }).limit(60),
      ]);
      if (logsRes.data) setDailyLogs(logsRes.data as DailyLog[]);
      if (atkRes.data) setAttacks(atkRes.data as MigraineAttack[]);
      if (medRes.data) setMeds(medRes.data as MedicationLog[]);
      setIsDemoMode(false);
    };

    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session?.user) {
        const u = data.session.user;
        await loadProfileAndData(u.id, u.email || '', (u.user_metadata?.full_name as string) || 'User');
      }
      setAuthLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        const u = session.user;
        await loadProfileAndData(u.id, u.email || '', (u.user_metadata?.full_name as string) || 'User');
        await supabase!.from('app_events').insert({
          user_id: u.id,
          event_type: 'login',
          metadata: { provider: 'google' },
        });
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const logEvent = useCallback(
    async (event_type: LocalEvent['type'], metadata: Record<string, unknown> = {}) => {
      const ev: LocalEvent = { type: event_type, at: new Date().toISOString(), meta: metadata };
      setRecentEvents((prev) => [ev, ...prev].slice(0, 60));
      if (supabase && user && !isDemoMode) {
        await supabase.from('app_events').insert({
          user_id: user.id,
          event_type,
          metadata,
        });
      }
    },
    [user, isDemoMode]
  );

  const setLanguage = useCallback(
    (lang: LanguageCode) => {
      setLanguageState(lang);
      localStorage.setItem('ng_lang', lang);
      i18n.changeLanguage(lang);
      if (user) {
        setUser({ ...user, preferred_language: lang });
        if (supabase && !isDemoMode) {
          supabase.from('profiles').update({ preferred_language: lang }).eq('id', user.id).then(() => {});
        }
      }
      logEvent('language_switch', { language: lang });
    },
    [i18n, user, isDemoMode, logEvent]
  );

  const setCity = useCallback(
    (c: CityOption) => {
      setCityState(c);
      if (user) {
        setUser({ ...user, city_name: c.name, city_lat: c.lat, city_lon: c.lon });
        if (supabase && !isDemoMode) {
          supabase
            .from('profiles')
            .update({ city_name: c.name, city_lat: c.lat, city_lon: c.lon })
            .eq('id', user.id)
            .then(() => {});
        }
      }
    },
    [user, isDemoMode]
  );

  const addDailyLog = useCallback(
    async (log: Omit<DailyLog, 'id'>) => {
      const newLog: DailyLog = { ...log, id: crypto.randomUUID(), user_id: user?.id };
      setDailyLogs((prev) => {
        const filtered = prev.filter((l) => l.log_date !== log.log_date);
        return [newLog, ...filtered].sort((a, b) => b.log_date.localeCompare(a.log_date));
      });
      if (supabase && user && !isDemoMode) {
        await supabase.from('daily_logs').upsert(
          {
            user_id: user.id,
            log_date: log.log_date,
            sleep_hours: log.sleep_hours,
            stress_level: log.stress_level,
            hydration_liters: log.hydration_liters,
            caffeine_cups: log.caffeine_cups,
            pressure_msl: log.pressure_msl,
            pressure_delta_6h: log.pressure_delta_6h,
            pressure_delta_24h: log.pressure_delta_24h,
            temperature_c: log.temperature_c,
            humidity_pct: log.humidity_pct,
            pm2_5: log.pm2_5,
            notes: log.notes,
          },
          { onConflict: 'user_id,log_date' }
        );
      }
      await logEvent('daily_log', { date: log.log_date });
    },
    [user, isDemoMode, logEvent]
  );

  const addAttack = useCallback(
    async (atk: Omit<MigraineAttack, 'id'>) => {
      const newAtk: MigraineAttack = { ...atk, id: crypto.randomUUID(), user_id: user?.id };
      setAttacks((prev) => [newAtk, ...prev]);
      if (atk.ichd3_subtype && user) {
        setUser({ ...user, classified_subtype: atk.ichd3_subtype });
      }
      if (supabase && user && !isDemoMode) {
        await supabase.from('migraine_attacks').insert({
          user_id: user.id,
          started_at: atk.started_at,
          duration_hours: atk.duration_hours,
          intensity: atk.intensity,
          ml_subtype: atk.ml_subtype,
          ml_confidence: atk.ml_confidence,
          ichd3_subtype: atk.ichd3_subtype,
          ichd3_code: atk.ichd3_code,
          hybrid_status: atk.hybrid_status,
          red_flags: atk.red_flags,
          triggers: atk.triggers,
          notes: atk.notes,
        });
        if (atk.ichd3_subtype) {
          await supabase.from('profiles').update({ classified_subtype: atk.ichd3_subtype }).eq('id', user.id);
        }
      }
      await logEvent('attack_logged', { subtype: atk.ichd3_subtype });
    },
    [user, isDemoMode, logEvent]
  );

  const addMedication = useCallback(
    async (med: Omit<MedicationLog, 'id'>) => {
      const newMed: MedicationLog = { ...med, id: crypto.randomUUID(), user_id: user?.id };
      setMeds((prev) => [newMed, ...prev]);
      if (supabase && user && !isDemoMode) {
        await supabase.from('medication_logs').insert({
          user_id: user.id,
          taken_date: med.taken_date,
          drug_name: med.drug_name,
          drug_class: med.drug_class,
          dose_mg: med.dose_mg,
          notes: med.notes,
        });
      }
    },
    [user, isDemoMode]
  );

  const signInWithGoogle = useCallback(async () => {
    if (!supabase) return;
    const isNativeCapacitor =
      typeof window !== 'undefined' &&
      Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: isNativeCapacitor ? 'com.neuroguard.app://login-callback' : window.location.origin,
      },
    });
  }, []);

  const enterDemo = useCallback(
    (role: 'user' | 'admin') => {
      const demoProfile: UserProfile = {
        id: role === 'admin' ? 'demo-admin-001' : 'demo-patient-001',
        email: role === 'admin' ? 'admin@neuroguard.local' : 'patient@neuroguard.local',
        full_name: role === 'admin' ? 'Dr. Ananya Rao (Admin)' : 'Karthik Subramanian',
        role,
        preferred_language: language,
        city_name: city.name,
        city_lat: city.lat,
        city_lon: city.lon,
        classified_subtype: 'Typical aura with migraine',
      };
      setIsDemoMode(true);
      setUser(demoProfile);
      localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(demoProfile));
      logEvent('login', { mode: 'demo', role });
    },
    [language, city, logEvent]
  );

  const signOut = useCallback(async () => {
    if (supabase && !isDemoMode) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem(STORAGE_KEY_USER);
    setUser(null);
  }, [isDemoMode]);

  const fetchAdminStats = useCallback(async (): Promise<AdminStats> => {
    if (supabase && !isDemoMode) {
      const { data, error } = await supabase.rpc('get_admin_dashboard_stats');
      if (!error && data) {
        return {
          ...(data as Omit<AdminStats, 'source'>),
          daily_activity: ((data as AdminStats).daily_activity || []).map((d) => ({
            ...d,
            date: d.date.slice(5),
          })),
          source: 'supabase',
        };
      }
    }
    return buildDemoAdminStats(recentEvents);
  }, [isDemoMode, recentEvents]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        isDemoMode,
        language,
        setLanguage,
        city,
        setCity,
        weather,
        weatherLoading,
        refreshWeather,
        dailyLogs,
        attacks,
        meds,
        addDailyLog,
        addAttack,
        addMedication,
        logEvent,
        signInWithGoogle,
        enterDemo,
        signOut,
        fetchAdminStats,
        recentEvents,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
