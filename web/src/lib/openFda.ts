import drugFallback from '../data/drugFallback.json';
import type { DrugClass, MedicationLog } from '../types';

export interface DrugLookupResult {
  name: string;
  indications: string;
  warnings: string;
  drug_interactions: string;
  source: 'openfda' | 'local-fallback';
}

export interface MOHSummary {
  highRiskDays: number; // triptans, ergots, opioids, combination (threshold >= 10)
  highRiskLimit: number;
  highRiskStatus: 'safe' | 'warning' | 'alert';
  simpleDays: number; // nsaids, simple analgesics (threshold >= 15)
  simpleLimit: number;
  simpleStatus: 'safe' | 'warning' | 'alert';
  byClass: Record<DrugClass, number>;
}

const HIGH_RISK_CLASSES: DrugClass[] = ['triptan', 'ergot', 'opioid', 'combination'];
const SIMPLE_CLASSES: DrugClass[] = ['nsaid', 'simple_analgesic'];

export function computeMOHStatus(logs: MedicationLog[]): MOHSummary {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);

  const recent = logs.filter((l) => new Date(l.taken_date) >= cutoff);

  const highRiskDates = new Set<string>();
  const simpleDates = new Set<string>();
  const byClass: Record<DrugClass, Set<string>> = {
    triptan: new Set(),
    ergot: new Set(),
    opioid: new Set(),
    combination: new Set(),
    nsaid: new Set(),
    simple_analgesic: new Set(),
    preventive: new Set(),
  };

  for (const log of recent) {
    byClass[log.drug_class].add(log.taken_date);
    if (HIGH_RISK_CLASSES.includes(log.drug_class)) {
      highRiskDates.add(log.taken_date);
    } else if (SIMPLE_CLASSES.includes(log.drug_class)) {
      simpleDates.add(log.taken_date);
    }
  }

  const highRiskDays = highRiskDates.size;
  const simpleDays = simpleDates.size;

  return {
    highRiskDays,
    highRiskLimit: 10,
    highRiskStatus: highRiskDays >= 10 ? 'alert' : highRiskDays >= 7 ? 'warning' : 'safe',
    simpleDays,
    simpleLimit: 15,
    simpleStatus: simpleDays >= 15 ? 'alert' : simpleDays >= 11 ? 'warning' : 'safe',
    byClass: {
      triptan: byClass.triptan.size,
      ergot: byClass.ergot.size,
      opioid: byClass.opioid.size,
      combination: byClass.combination.size,
      nsaid: byClass.nsaid.size,
      simple_analgesic: byClass.simple_analgesic.size,
      preventive: byClass.preventive.size,
    },
  };
}

function truncateText(text: string | undefined, maxLen = 520): string {
  if (!text) return 'No specific label text returned.';
  const cleaned = text.replace(/\s+/g, ' ').trim();
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen)}…` : cleaned;
}

export async function lookupDrugInfo(query: string): Promise<DrugLookupResult> {
  const cleaned = query.trim();
  const normalized = cleaned.toLowerCase();
  const alias = normalized === 'paracetamol' ? 'acetaminophen' : normalized;

  try {
    const url = `https://api.fda.gov/drug/label.json?search=openfda.generic_name:"${encodeURIComponent(
      alias
    )}"+openfda.brand_name:"${encodeURIComponent(alias)}"&limit=1`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      const item = data?.results?.[0];
      if (item) {
        return {
          name: item.openfda?.brand_name?.[0] || item.openfda?.generic_name?.[0] || cleaned,
          indications: truncateText(item.indications_and_usage?.[0]),
          warnings: truncateText(item.warnings?.[0] || item.warnings_and_cautions?.[0] || item.boxed_warning?.[0]),
          drug_interactions: truncateText(item.drug_interactions?.[0]),
          source: 'openfda',
        };
      }
    }
  } catch {
    // Fall back to curated local JSON
  }

  const fallbackMap = drugFallback as Record<
    string,
    { name: string; indications: string; warnings: string; drug_interactions: string }
  >;
  const hit =
    fallbackMap[alias] ||
    Object.values(fallbackMap).find((d) => d.name.toLowerCase().includes(normalized));

  if (hit) {
    return { ...hit, source: 'local-fallback' };
  }

  return {
    name: cleaned,
    indications: 'No offline entry found for this drug. Try Sumatriptan, Rizatriptan, Ibuprofen, Naproxen, Paracetamol, Excedrin, Ergotamine, or Topiramate.',
    warnings: 'Always verify dosing and contraindications with a licensed physician or pharmacist.',
    drug_interactions: 'Consult your pharmacist before combining acute migraine medications with daily prescriptions.',
    source: 'local-fallback',
  };
}
