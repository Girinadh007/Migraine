import type { DailyLog, ForecastResult, MigraineAttack, WeatherSnapshot } from '../types';

/**
 * Adaptive 24–48h Migraine Forecaster (Step 4)
 * - Days 1–13 (Cold Start): Population-level clinical weights combining
 *   barometric pressure deltas, sleep, stress, hydration, PM2.5, and subtype sensitivity.
 * - Days 14+ (Personalized): Dynamically shifts feature weights using the user's
 *   own historical correlation between daily logs and logged migraine attacks.
 */

const BASE_WEIGHTS = {
  pressure: 0.28,
  sleep: 0.24,
  stress: 0.22,
  hydration: 0.14,
  airQuality: 0.12,
};

function subtypeSensitivity(subtype?: string): number {
  if (!subtype) return 1.0;
  if (subtype.includes('Chronic')) return 1.18;
  if (subtype.includes('Basilar') || subtype.includes('hemiplegic')) return 1.12;
  if (subtype.includes('Typical aura')) return 1.06;
  return 1.0;
}

function normalize(val: number, min: number, max: number): number {
  return Math.max(0, Math.min(1, (val - min) / (max - min)));
}

function computePersonalizedWeights(logs: DailyLog[], attacks: MigraineAttack[]) {
  if (logs.length < 14 || attacks.length < 2) {
    return { ...BASE_WEIGHTS };
  }

  const attackDates = new Set(attacks.map((a) => a.started_at.slice(0, 10)));
  const attackLogs = logs.filter((l) => attackDates.has(l.log_date));
  const calmLogs = logs.filter((l) => !attackDates.has(l.log_date));

  if (attackLogs.length === 0 || calmLogs.length === 0) {
    return { ...BASE_WEIGHTS };
  }

  const avg = (arr: DailyLog[], fn: (l: DailyLog) => number) =>
    arr.reduce((s, x) => s + fn(x), 0) / arr.length;

  // Effect sizes comparing attack days vs calm days
  const pressureDiff = Math.abs(
    avg(attackLogs, (l) => l.pressure_delta_24h ?? 0) - avg(calmLogs, (l) => l.pressure_delta_24h ?? 0)
  );
  const sleepDiff = Math.max(
    0,
    avg(calmLogs, (l) => l.sleep_hours) - avg(attackLogs, (l) => l.sleep_hours)
  );
  const stressDiff = Math.max(
    0,
    avg(attackLogs, (l) => l.stress_level) - avg(calmLogs, (l) => l.stress_level)
  );
  const hydrationDiff = Math.max(
    0,
    avg(calmLogs, (l) => l.hydration_liters) - avg(attackLogs, (l) => l.hydration_liters)
  );
  const aqDiff = Math.max(
    0,
    avg(attackLogs, (l) => l.pm2_5 ?? 25) - avg(calmLogs, (l) => l.pm2_5 ?? 25)
  );

  // Blend observed shifts gently with base priors to avoid overfitting small personal histories
  const raw = {
    pressure: BASE_WEIGHTS.pressure + pressureDiff * 0.03,
    sleep: BASE_WEIGHTS.sleep + sleepDiff * 0.08,
    stress: BASE_WEIGHTS.stress + stressDiff * 0.05,
    hydration: BASE_WEIGHTS.hydration + hydrationDiff * 0.08,
    airQuality: BASE_WEIGHTS.airQuality + aqDiff * 0.004,
  };

  const sum = Object.values(raw).reduce((a, b) => a + b, 0);
  return {
    pressure: Number((raw.pressure / sum).toFixed(3)),
    sleep: Number((raw.sleep / sum).toFixed(3)),
    stress: Number((raw.stress / sum).toFixed(3)),
    hydration: Number((raw.hydration / sum).toFixed(3)),
    airQuality: Number((raw.airQuality / sum).toFixed(3)),
  };
}

export function computeForecast(
  weather: WeatherSnapshot,
  latestLog: DailyLog | undefined,
  allLogs: DailyLog[],
  attacks: MigraineAttack[],
  classifiedSubtype?: string
): ForecastResult {
  const daysLogged = allLogs.length;
  const isPersonalized = daysLogged >= 14;
  const weights = isPersonalized ? computePersonalizedWeights(allLogs, attacks) : { ...BASE_WEIGHTS };

  const sleep = latestLog?.sleep_hours ?? 6.5;
  const stress = latestLog?.stress_level ?? 5;
  const hydration = latestLog?.hydration_liters ?? 1.8;

  // Individual normalized risk components (0..1)
  const pressureDropRisk = normalize(
    Math.abs(Math.min(weather.pressure_delta_24h, 0)) * 0.65 +
      Math.abs(Math.min(weather.pressure_delta_6h, 0)) * 1.1,
    0,
    10
  );
  const sleepRisk = normalize(8 - sleep, 0, 4);
  const stressRisk = normalize(stress, 1, 10);
  const hydrationRisk = normalize(2.5 - hydration, 0, 2);
  const aqRisk = normalize(weather.pm2_5, 10, 120);

  const weightedSum =
    pressureDropRisk * weights.pressure +
    sleepRisk * weights.sleep +
    stressRisk * weights.stress +
    hydrationRisk * weights.hydration +
    aqRisk * weights.airQuality;

  const risk_score = Math.round(
    Math.max(5, Math.min(98, weightedSum * 100 * subtypeSensitivity(classifiedSubtype)))
  );

  const risk_level: 'low' | 'moderate' | 'high' =
    risk_score >= 65 ? 'high' : risk_score >= 38 ? 'moderate' : 'low';

  const contributions = [
    {
      key: 'pressure',
      label: 'Barometric Pressure Shift',
      contribution: Math.round(pressureDropRisk * weights.pressure * 100),
      detail: `Δ6h ${weather.pressure_delta_6h >= 0 ? '+' : ''}${weather.pressure_delta_6h} hPa · Δ24h ${weather.pressure_delta_24h >= 0 ? '+' : ''}${weather.pressure_delta_24h} hPa`,
    },
    {
      key: 'sleep',
      label: 'Sleep Deficit',
      contribution: Math.round(sleepRisk * weights.sleep * 100),
      detail: `${sleep.toFixed(1)}h logged (target 7.5–8.5h)`,
    },
    {
      key: 'stress',
      label: 'Stress Load',
      contribution: Math.round(stressRisk * weights.stress * 100),
      detail: `${stress}/10 self-reported`,
    },
    {
      key: 'hydration',
      label: 'Hydration Gap',
      contribution: Math.round(hydrationRisk * weights.hydration * 100),
      detail: `${hydration.toFixed(1)}L logged (target 2.5L)`,
    },
    {
      key: 'airQuality',
      label: 'Air Quality (PM2.5)',
      contribution: Math.round(aqRisk * weights.airQuality * 100),
      detail: `${weather.pm2_5.toFixed(1)} µg/m³`,
    },
  ].sort((a, b) => b.contribution - a.contribution);

  return {
    mode: isPersonalized ? 'personalized' : 'cold_start',
    days_logged: daysLogged,
    days_until_personalized: Math.max(0, 14 - daysLogged),
    risk_score,
    risk_level,
    top_triggers: contributions.slice(0, 3),
    weights_used: weights,
  };
}
