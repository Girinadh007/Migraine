import { AlertTriangle, CheckCircle2, Pill, Plus, Search, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { computeMOHStatus, lookupDrugInfo, type DrugLookupResult } from '../lib/openFda';
import type { DrugClass } from '../types';

const QUICK_DRUGS = ['Sumatriptan', 'Rizatriptan', 'Ibuprofen', 'Naproxen', 'Excedrin', 'Topiramate'];

export function MedicationsPage() {
  const { t } = useTranslation();
  const { meds, addMedication, logEvent } = useApp();
  const moh = useMemo(() => computeMOHStatus(meds), [meds]);

  const [drugName, setDrugName] = useState('Sumatriptan');
  const [drugClass, setDrugClass] = useState<DrugClass>('triptan');
  const [doseMg, setDoseMg] = useState(50);

  const [query, setQuery] = useState('Sumatriptan');
  const [searching, setSearching] = useState(false);
  const [lookup, setLookup] = useState<DrugLookupResult | null>(null);

  const handleAddMed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drugName.trim()) return;
    await addMedication({
      taken_date: new Date().toISOString().slice(0, 10),
      drug_name: drugName.trim(),
      drug_class: drugClass,
      dose_mg: doseMg || undefined,
    });
  };

  const handleLookup = async (nameOverride?: string) => {
    const q = (nameOverride ?? query).trim();
    if (!q) return;
    setQuery(q);
    setSearching(true);
    const res = await lookupDrugInfo(q);
    setLookup(res);
    setSearching(false);
    await logEvent('drug_check', { drug: q, source: res.source });
  };

  const statusBadge = (status: 'safe' | 'warning' | 'alert') => {
    if (status === 'alert') {
      return (
        <span className="badge bg-rose-100 text-rose-800">
          <ShieldAlert className="w-3.5 h-3.5" />
          {t('meds.mohAlert')}
        </span>
      );
    }
    if (status === 'warning') {
      return (
        <span className="badge bg-amber-100 text-amber-800">
          <AlertTriangle className="w-3.5 h-3.5" />
          {t('meds.mohWarning')}
        </span>
      );
    }
    return (
      <span className="badge bg-emerald-100 text-emerald-800">
        <CheckCircle2 className="w-3.5 h-3.5" />
        {t('meds.mohSafe')}
      </span>
    );
  };

  const barColor = (status: 'safe' | 'warning' | 'alert') =>
    status === 'alert' ? 'bg-rose-500' : status === 'warning' ? 'bg-amber-500' : 'bg-emerald-500';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
          {t('meds.title')}
        </h1>
        <p className="text-sm text-slate-500 mt-1">{t('meds.subtitle')}</p>
      </div>

      {/* MOH 30-day rolling trackers */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="card p-6 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">{t('meds.highRiskTitle')}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{t('meds.highRiskNote')}</p>
            </div>
            {statusBadge(moh.highRiskStatus)}
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold text-slate-900">{moh.highRiskDays}</span>
            <span className="text-sm text-slate-500">/ {moh.highRiskLimit} days (rolling 30d)</span>
          </div>
          <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barColor(moh.highRiskStatus)}`}
              style={{ width: `${Math.min(100, (moh.highRiskDays / moh.highRiskLimit) * 100)}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-slate-600">
            <span>Triptan: <strong>{moh.byClass.triptan}d</strong></span>
            <span>· Ergot: <strong>{moh.byClass.ergot}d</strong></span>
            <span>· Opioid: <strong>{moh.byClass.opioid}d</strong></span>
            <span>· Combo: <strong>{moh.byClass.combination}d</strong></span>
          </div>
        </div>

        <div className="card p-6 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">{t('meds.simpleTitle')}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{t('meds.simpleNote')}</p>
            </div>
            {statusBadge(moh.simpleStatus)}
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-3xl font-extrabold text-slate-900">{moh.simpleDays}</span>
            <span className="text-sm text-slate-500">/ {moh.simpleLimit} days (rolling 30d)</span>
          </div>
          <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${barColor(moh.simpleStatus)}`}
              style={{ width: `${Math.min(100, (moh.simpleDays / moh.simpleLimit) * 100)}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-slate-600">
            <span>NSAID: <strong>{moh.byClass.nsaid}d</strong></span>
            <span>· Simple analgesic: <strong>{moh.byClass.simple_analgesic}d</strong></span>
            <span>· Preventive (exempt): <strong>{moh.byClass.preventive}d</strong></span>
          </div>
        </div>
      </div>

      {/* openFDA Drug Label & Interaction Lookup */}
      <div className="card p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Search className="w-4 h-4 text-indigo-600" />
            {t('meds.fdaLookupTitle')}
          </h2>
          {lookup && (
            <span
              className={`badge ${
                lookup.source === 'openfda'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {lookup.source === 'openfda' ? 'openFDA Live API' : 'Local JSON Fallback'}
            </span>
          )}
        </div>

        <div className="flex gap-2.5 flex-wrap">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
            placeholder="e.g., Sumatriptan, Ibuprofen, Rizatriptan…"
            className="input-field flex-1 min-w-[220px]"
          />
          <button onClick={() => handleLookup()} disabled={searching} className="btn-primary">
            {searching ? t('common.loading') : t('meds.searchBtn')}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {QUICK_DRUGS.map((d) => (
            <button
              key={d}
              onClick={() => handleLookup(d)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 transition"
            >
              {d}
            </button>
          ))}
        </div>

        {lookup && (
          <div className="grid md:grid-cols-3 gap-4 pt-2">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
                {t('meds.indications')}
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{lookup.indications}</p>
            </div>
            <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/70 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-800">
                {t('meds.warnings')}
              </div>
              <p className="text-xs text-amber-950/90 leading-relaxed">{lookup.warnings}</p>
            </div>
            <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200/70 space-y-1.5">
              <div className="text-xs font-bold uppercase tracking-wider text-rose-800">
                {t('meds.interactions')}
              </div>
              <p className="text-xs text-rose-950/90 leading-relaxed">{lookup.drug_interactions}</p>
            </div>
          </div>
        )}
      </div>

      {/* Add medication log + recent table */}
      <div className="grid lg:grid-cols-5 gap-6 items-start">
        <form onSubmit={handleAddMed} className="lg:col-span-2 card p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Pill className="w-4 h-4 text-teal-600" />
            {t('meds.logMedTitle')}
          </h2>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600">{t('meds.drugName')}</span>
            <input
              type="text"
              value={drugName}
              onChange={(e) => setDrugName(e.target.value)}
              className="input-field py-2"
              required
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600">{t('meds.drugClass')}</span>
            <select
              value={drugClass}
              onChange={(e) => setDrugClass(e.target.value as DrugClass)}
              className="input-field py-2"
            >
              <option value="triptan">Triptan (MOH ≥10d)</option>
              <option value="ergot">Ergot (MOH ≥10d)</option>
              <option value="opioid">Opioid (MOH ≥10d)</option>
              <option value="combination">Combination Analgesic (MOH ≥10d)</option>
              <option value="nsaid">NSAID (MOH ≥15d)</option>
              <option value="simple_analgesic">Simple Analgesic (MOH ≥15d)</option>
              <option value="preventive">Preventive (Exempt from MOH)</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-600">{t('meds.doseMg')}</span>
            <input
              type="number"
              min={1}
              max={2000}
              value={doseMg}
              onChange={(e) => setDoseMg(Number(e.target.value))}
              className="input-field py-2"
            />
          </label>

          <button type="submit" className="btn-primary w-full">
            <Plus className="w-4 h-4" />
            {t('meds.addDose')}
          </button>
        </form>

        <div className="lg:col-span-3 card p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">{t('meds.recentLogs')}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="pb-2 pr-3">Date</th>
                  <th className="pb-2 pr-3">Drug</th>
                  <th className="pb-2 pr-3">Class</th>
                  <th className="pb-2">Dose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {meds.slice(0, 12).map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">{m.taken_date}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{m.drug_name}</td>
                    <td className="py-2.5 pr-3">
                      <span className="badge bg-slate-100 text-slate-700">{m.drug_class}</span>
                    </td>
                    <td className="py-2.5 text-slate-600">{m.dose_mg ? `${m.dose_mg} mg` : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
