import type { AdminStats, DailyLog, MedicationLog, MigraineAttack } from '../types';

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export function buildDemoDailyLogs(): DailyLog[] {
  // 16 days of history so the user can see Personalized Mode active immediately (or adjust in UI)
  return Array.from({ length: 16 }, (_, i) => {
    const day = 15 - i;
    const storm = day === 1 || day === 5 || day === 11;
    return {
      id: `demo-log-${i}`,
      log_date: daysAgo(day),
      sleep_hours: storm ? 5.2 + (i % 2) * 0.4 : 7.0 + (i % 3) * 0.4,
      stress_level: storm ? 8 : 3 + (i % 4),
      hydration_liters: storm ? 1.3 : 2.1 + (i % 3) * 0.25,
      caffeine_cups: storm ? 3 : 1 + (i % 2),
      pressure_msl: storm ? 1005.4 : 1013.2 + (i % 4) * 0.7,
      pressure_delta_6h: storm ? -4.1 : 0.4 - (i % 3) * 0.5,
      pressure_delta_24h: storm ? -7.8 : 0.8 - (i % 4) * 0.8,
      temperature_c: 27 + (i % 5),
      humidity_pct: storm ? 81 : 58 + (i % 10),
      pm2_5: storm ? 64 : 26 + (i % 18),
    };
  }).reverse();
}

export function buildDemoAttacks(): MigraineAttack[] {
  return [
    {
      id: 'demo-atk-1',
      started_at: `${daysAgo(1)}T14:30:00Z`,
      duration_hours: 9,
      intensity: 3,
      ml_subtype: 'Typical aura with migraine',
      ml_confidence: 0.91,
      ichd3_subtype: 'Typical aura with migraine',
      ichd3_code: 'ICHD-3 1.2.1.1',
      hybrid_status: 'agreed',
      red_flags: [],
      triggers: ['Barometric pressure drop (-7.8 hPa)', 'Short sleep (5.2h)', 'High stress (8/10)'],
      notes: 'Zig-zag visual aura lasting ~25 minutes before unilateral throbbing pain.',
    },
    {
      id: 'demo-atk-2',
      started_at: `${daysAgo(5)}T18:00:00Z`,
      duration_hours: 14,
      intensity: 2,
      ml_subtype: 'Typical aura with migraine',
      ml_confidence: 0.86,
      ichd3_subtype: 'Typical aura with migraine',
      ichd3_code: 'ICHD-3 1.2.1.1',
      hybrid_status: 'agreed',
      red_flags: [],
      triggers: ['Pressure drop', 'Dehydration (1.3L)'],
      notes: 'Responded to sumatriptan 50mg taken early.',
    },
    {
      id: 'demo-atk-3',
      started_at: `${daysAgo(11)}T09:15:00Z`,
      duration_hours: 6,
      intensity: 2,
      ml_subtype: 'Migraine without aura',
      ml_confidence: 0.78,
      ichd3_subtype: 'Migraine without aura',
      ichd3_code: 'ICHD-3 1.1',
      hybrid_status: 'agreed',
      red_flags: [],
      triggers: ['High PM2.5 (64 µg/m³)', 'Sleep deficit'],
      notes: 'Mild photophobia and nausea; resolved after rest in dark room.',
    },
  ];
}

export function buildDemoMeds(): MedicationLog[] {
  return [
    { id: 'm1', taken_date: daysAgo(1), drug_name: 'Sumatriptan', drug_class: 'triptan', dose_mg: 50 },
    { id: 'm2', taken_date: daysAgo(5), drug_name: 'Sumatriptan', drug_class: 'triptan', dose_mg: 50 },
    { id: 'm3', taken_date: daysAgo(7), drug_name: 'Excedrin Migraine', drug_class: 'combination', dose_mg: 500 },
    { id: 'm4', taken_date: daysAgo(10), drug_name: 'Rizatriptan', drug_class: 'triptan', dose_mg: 10 },
    { id: 'm5', taken_date: daysAgo(11), drug_name: 'Ibuprofen', drug_class: 'nsaid', dose_mg: 400 },
    { id: 'm6', taken_date: daysAgo(14), drug_name: 'Naproxen', drug_class: 'nsaid', dose_mg: 500 },
    { id: 'm7', taken_date: daysAgo(18), drug_name: 'Sumatriptan', drug_class: 'triptan', dose_mg: 50 },
    { id: 'm8', taken_date: daysAgo(21), drug_name: 'Paracetamol', drug_class: 'simple_analgesic', dose_mg: 500 },
    { id: 'm9', taken_date: daysAgo(24), drug_name: 'Sumatriptan', drug_class: 'triptan', dose_mg: 50 },
    { id: 'm10', taken_date: daysAgo(26), drug_name: 'Topiramate', drug_class: 'preventive', dose_mg: 25 },
  ];
}

export function buildDemoAdminStats(extraEvents: { type: string }[]): AdminStats {
  const drugChecksExtra = extraEvents.filter((e) => e.type === 'drug_check').length;
  const pdfExtra = extraEvents.filter((e) => e.type === 'pdf_export').length;
  const atkExtra = extraEvents.filter((e) => e.type === 'attack_logged').length;

  const daily_activity = Array.from({ length: 30 }, (_, idx) => {
    const day = 29 - idx;
    const wave = Math.round(Math.sin(idx / 3.2) * 4 + Math.cos(idx / 5) * 2);
    return {
      date: daysAgo(day).slice(5),
      active_users: Math.max(8, 15 + wave),
      attacks: Math.max(1, 3 + (idx % 4 === 0 ? 3 : idx % 3 === 0 ? 1 : 0)),
      events: Math.max(18, 34 + wave * 3),
    };
  });

  return {
    total_users: 25,
    dau: 18,
    mau: 25,
    attacks_logged: 94 + atkExtra,
    drug_checks: 62 + drugChecksExtra,
    pdf_exports: 31 + pdfExtra,
    languages: [
      { language: 'en', count: 9 },
      { language: 'ta', count: 5 },
      { language: 'te', count: 4 },
      { language: 'hi', count: 4 },
      { language: 'es', count: 3 },
    ],
    daily_activity,
    source: 'demo-seed',
  };
}
