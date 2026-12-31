export type LanguageCode = 'en' | 'ta' | 'te' | 'hi' | 'es';

export type UserRole = 'user' | 'admin';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string;
  role: UserRole;
  preferred_language: LanguageCode;
  city_name: string;
  city_lat: number;
  city_lon: number;
  classified_subtype?: string;
}

export interface CityOption {
  name: string;
  country: string;
  lat: number;
  lon: number;
}

export interface WeatherSnapshot {
  city: string;
  lat: number;
  lon: number;
  timestamp: string;
  pressure_msl: number;
  pressure_delta_6h: number;
  pressure_delta_24h: number;
  temperature_c: number;
  humidity_pct: number;
  pm2_5: number;
  hourly_pressure: { time: string; pressure: number }[];
  source: 'open-meteo' | 'fallback';
}

export interface DailyLog {
  id: string;
  user_id?: string;
  log_date: string;
  sleep_hours: number;
  stress_level: number;
  hydration_liters: number;
  caffeine_cups: number;
  pressure_msl?: number;
  pressure_delta_6h?: number;
  pressure_delta_24h?: number;
  temperature_c?: number;
  humidity_pct?: number;
  pm2_5?: number;
  notes?: string;
}

export interface MigraineAttack {
  id: string;
  user_id?: string;
  started_at: string;
  duration_hours: number;
  intensity: number;
  ml_subtype?: string;
  ml_confidence?: number;
  ichd3_subtype?: string;
  ichd3_code?: string;
  hybrid_status?: 'agreed' | 'rule_override' | 'review_mismatch' | 'urgent_referral';
  red_flags: string[];
  triggers: string[];
  notes?: string;
}

export type DrugClass =
  | 'triptan'
  | 'ergot'
  | 'opioid'
  | 'combination'
  | 'nsaid'
  | 'simple_analgesic'
  | 'preventive';

export interface MedicationLog {
  id: string;
  user_id?: string;
  taken_date: string;
  drug_name: string;
  drug_class: DrugClass;
  dose_mg?: number;
  notes?: string;
}

export interface AppEvent {
  id: string;
  user_id?: string;
  event_type:
    | 'login'
    | 'language_switch'
    | 'attack_logged'
    | 'daily_log'
    | 'drug_check'
    | 'pdf_export'
    | 'classification_run';
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ForecastResult {
  mode: 'cold_start' | 'personalized';
  days_logged: number;
  days_until_personalized: number;
  risk_score: number;
  risk_level: 'low' | 'moderate' | 'high';
  top_triggers: {
    key: string;
    label: string;
    contribution: number;
    detail: string;
  }[];
  weights_used: Record<string, number>;
}

export interface SymptomInput {
  Age: number;
  Duration: number; // 1: <1d (4-24h), 2: 1-2d, 3: 2-3d
  Frequency: number; // attacks/month
  Location: number; // 0: none, 1: unilateral, 2: bilateral
  Character: number; // 0: none, 1: pulsating, 2: constant
  Intensity: number; // 0: none, 1: mild, 2: moderate, 3: severe
  Nausea: number;
  Vomit: number;
  Phonophobia: number;
  Photophobia: number;
  Visual: number; // 0..4
  Sensory: number; // 0..2
  Dysphasia: number;
  Dysarthria: number;
  Vertigo: number;
  Tinnitus: number;
  Hypoacusis: number;
  Diplopia: number;
  Defect: number;
  Conscience: number;
  Paresthesia: number;
  DPF: number;
  // Extended ICHD-3 fields
  aggravated_by_activity: boolean;
  thunderclap_onset: boolean;
  motor_weakness: boolean;
  monocular_visual_loss: boolean;
  fever_stiff_neck: boolean;
  new_onset_over_50: boolean;
  headache_days_per_month: number;
  migraine_days_per_month: number;
}

export interface ICHD3Result {
  ichd3_subtype: string;
  ichd3_code: string;
  confidence: 'rule_match' | 'uncertain';
  rationale: string;
  urgent_red_flag: boolean;
  red_flags: string[];
  criteria: {
    duration_4_to_72h: boolean;
    pain_traits_count: number;
    pain_traits_met: boolean;
    associated_symptoms_met: boolean;
    has_typical_aura: boolean;
    brainstem_symptoms_count: number;
    meets_migraine_headache: boolean;
  };
}

export interface MLPredictionResult {
  model: string;
  predicted_subtype: string;
  confidence: number;
  probabilities: Record<string, number>;
  source: 'fastapi' | 'local-fallback';
}

export interface HybridClassificationResult {
  ml: MLPredictionResult;
  ichd3: ICHD3Result;
  hybrid: {
    status: 'agreed' | 'rule_override' | 'review_mismatch' | 'urgent_referral';
    final_label: string;
    agreement: boolean;
    summary: string;
    precautions: string[];
  };
}

export interface AdminStats {
  total_users: number;
  dau: number;
  mau: number;
  attacks_logged: number;
  drug_checks: number;
  pdf_exports: number;
  languages: { language: string; count: number }[];
  daily_activity: { date: string; active_users: number; attacks: number; events: number }[];
  source: 'supabase' | 'demo-seed';
}
