import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Cpu,
  ShieldAlert,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import { runHybridClassification } from '../lib/ichd3Engine';
import type { HybridClassificationResult, SymptomInput } from '../types';

const DEFAULT_INPUT: SymptomInput = {
  Age: 30,
  Duration: 1,
  Frequency: 3,
  Location: 1,
  Character: 1,
  Intensity: 2,
  Nausea: 1,
  Vomit: 0,
  Phonophobia: 1,
  Photophobia: 1,
  Visual: 2,
  Sensory: 0,
  Dysphasia: 0,
  Dysarthria: 0,
  Vertigo: 0,
  Tinnitus: 0,
  Hypoacusis: 0,
  Diplopia: 0,
  Defect: 0,
  Conscience: 0,
  Paresthesia: 0,
  DPF: 0,
  aggravated_by_activity: true,
  thunderclap_onset: false,
  motor_weakness: false,
  monocular_visual_loss: false,
  fever_stiff_neck: false,
  new_onset_over_50: false,
  headache_days_per_month: 3,
  migraine_days_per_month: 3,
};

const NORMAL_PRESET: SymptomInput = {
  ...DEFAULT_INPUT,
  Location: 0,
  Character: 0,
  Intensity: 0,
  Nausea: 0,
  Vomit: 0,
  Phonophobia: 0,
  Photophobia: 0,
  Visual: 0,
  Sensory: 0,
  Dysphasia: 0,
  Dysarthria: 0,
  Vertigo: 0,
  Tinnitus: 0,
  Hypoacusis: 0,
  Diplopia: 0,
  Defect: 0,
  Conscience: 0,
  Paresthesia: 0,
  aggravated_by_activity: false,
  headache_days_per_month: 0,
  migraine_days_per_month: 0,
};

export function ClassifyPage() {
  const { t } = useTranslation();
  const { addAttack, logEvent } = useApp();
  const [form, setForm] = useState<SymptomInput>(DEFAULT_INPUT);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<HybridClassificationResult | null>(null);
  const [saved, setSaved] = useState(false);

  const toggle = (key: keyof SymptomInput) => {
    setForm((prev) => {
      const val = prev[key];
      if (typeof val === 'boolean') return { ...prev, [key]: !val };
      return { ...prev, [key]: val ? 0 : 1 };
    });
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setSaved(false);
    const res = await runHybridClassification(form);
    setResult(res);
    setRunning(false);
    logEvent('classification_run', {
      ml_subtype: res.ml.predicted_subtype,
      ichd3_subtype: res.ichd3.ichd3_subtype,
      status: res.hybrid.status,
    });
  };

  const handleSaveAttack = async () => {
    if (!result) return;
    await addAttack({
      started_at: new Date().toISOString(),
      duration_hours: form.Duration === 1 ? 8 : form.Duration === 2 ? 32 : 56,
      intensity: form.Intensity,
      ml_subtype: result.ml.predicted_subtype,
      ml_confidence: result.ml.confidence,
      ichd3_subtype: result.ichd3.ichd3_subtype,
      ichd3_code: result.ichd3.ichd3_code,
      hybrid_status: result.hybrid.status,
      red_flags: result.ichd3.red_flags,
      triggers: [],
      notes: result.hybrid.summary,
    });
    setSaved(true);
  };

  const probData = result
    ? Object.entries(result.ml.probabilities)
        .slice(0, 5)
        .map(([name, p]) => ({
          name: name.replace('Typical aura ', 'Typ. Aura ').replace('hemiplegic migraine', 'Hemiplegic'),
          pct: Math.round(p * 100),
        }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {t('classify.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-3xl">{t('classify.subtitle')}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setForm(NORMAL_PRESET);
              setResult(null);
              setSaved(false);
            }}
            className="btn-secondary text-xs py-2 border-emerald-200 text-emerald-800 hover:bg-emerald-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Normal / No Symptoms Preset
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(DEFAULT_INPUT);
              setResult(null);
              setSaved(false);
            }}
            className="btn-secondary text-xs py-2"
          >
            Typical Aura Preset
          </button>
        </div>
      </div>

      <div className="grid xl:grid-cols-12 gap-6 items-start">
        {/* Form */}
        <form onSubmit={handleAnalyze} className="xl:col-span-7 card p-6 space-y-6">
          {/* Core traits */}
          <div>
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-3">
              {t('classify.coreTraits')}
            </h2>
            <div className="grid sm:grid-cols-3 gap-3.5">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">Age</span>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={form.Age}
                  onChange={(e) => setForm({ ...form, Age: Number(e.target.value) })}
                  className="input-field py-2"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">Duration (ICHD-3)</span>
                <select
                  value={form.Duration}
                  onChange={(e) => setForm({ ...form, Duration: Number(e.target.value) })}
                  className="input-field py-2"
                >
                  <option value={1}>1: 4–24 hours (&lt; 1 day)</option>
                  <option value={2}>2: 24–48 hours (1–2 days)</option>
                  <option value={3}>3: 48–72 hours (2–3 days)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">Attacks / month</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={form.Frequency}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      Frequency: Number(e.target.value),
                      migraine_days_per_month: Number(e.target.value),
                    })
                  }
                  className="input-field py-2"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">Location</span>
                <select
                  value={form.Location}
                  onChange={(e) => setForm({ ...form, Location: Number(e.target.value) })}
                  className="input-field py-2"
                >
                  <option value={0}>0: None</option>
                  <option value={1}>1: Unilateral (one side)</option>
                  <option value={2}>2: Bilateral (both sides)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">Character</span>
                <select
                  value={form.Character}
                  onChange={(e) => setForm({ ...form, Character: Number(e.target.value) })}
                  className="input-field py-2"
                >
                  <option value={0}>0: None</option>
                  <option value={1}>1: Throbbing / Pulsating</option>
                  <option value={2}>2: Constant / Pressing</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">Intensity</span>
                <select
                  value={form.Intensity}
                  onChange={(e) => setForm({ ...form, Intensity: Number(e.target.value) })}
                  className="input-field py-2"
                >
                  <option value={0}>0: None (pain-free aura)</option>
                  <option value={1}>1: Mild</option>
                  <option value={2}>2: Moderate</option>
                  <option value={3}>3: Severe</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mt-4">
              {(
                [
                  ['Nausea', 'Nausea'],
                  ['Vomit', 'Vomiting'],
                  ['Photophobia', 'Photophobia (light)'],
                  ['Phonophobia', 'Phonophobia (sound)'],
                  ['aggravated_by_activity', 'Worse w/ activity'],
                  ['DPF', 'Family history (DPF)'],
                ] as [keyof SymptomInput, string][]
              ).map(([key, label]) => {
                const active = Boolean(form[key]);
                return (
                  <button
                    type="button"
                    key={key}
                    onClick={() => toggle(key)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition text-left ${
                      active
                        ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aura & neurological symptoms */}
          <div className="border-t border-slate-100 pt-5">
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-3">
              {t('classify.auraTraits')}
            </h2>
            <div className="grid sm:grid-cols-2 gap-3.5 mb-3.5">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">Visual aura severity (0–4)</span>
                <select
                  value={form.Visual}
                  onChange={(e) => setForm({ ...form, Visual: Number(e.target.value) })}
                  className="input-field py-2"
                >
                  <option value={0}>0: None</option>
                  <option value={1}>1: Mild flashes / spots</option>
                  <option value={2}>2: Zig-zag / scintillating</option>
                  <option value={3}>3: Partial scotoma</option>
                  <option value={4}>4: Severe visual disturbance</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">Sensory aura (0–2)</span>
                <select
                  value={form.Sensory}
                  onChange={(e) => setForm({ ...form, Sensory: Number(e.target.value) })}
                  className="input-field py-2"
                >
                  <option value={0}>0: None</option>
                  <option value={1}>1: Mild tingling</option>
                  <option value={2}>2: Spreading numbness / pins</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {(
                [
                  ['Dysphasia', 'Dysphasia (speech)'],
                  ['Dysarthria', 'Dysarthria (slurred)'],
                  ['Vertigo', 'Vertigo'],
                  ['Tinnitus', 'Tinnitus'],
                  ['Hypoacusis', 'Hearing loss'],
                  ['Defect', 'Visual field defect'],
                  ['Paresthesia', 'Paresthesia'],
                ] as [keyof SymptomInput, string][]
              ).map(([key, label]) => {
                const active = Boolean(form[key]);
                return (
                  <button
                    type="button"
                    key={key}
                    onClick={() => toggle(key)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition text-left ${
                      active
                        ? 'bg-teal-50 border-teal-300 text-teal-800'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Red flags & Extended ICHD-3 */}
          <div className="border-t border-slate-100 pt-5">
            <h2 className="text-sm font-bold text-rose-700 uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              {t('classify.redFlagsTitle')}
            </h2>

            <div className="grid sm:grid-cols-2 gap-3 mb-3.5">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">
                  Total headache days / month (≥15 = Chronic)
                </span>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={form.headache_days_per_month}
                  onChange={(e) =>
                    setForm({ ...form, headache_days_per_month: Number(e.target.value) })
                  }
                  className="input-field py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-slate-600">
                  Migraine days / month (≥8 = Chronic)
                </span>
                <input
                  type="number"
                  min={0}
                  max={31}
                  value={form.migraine_days_per_month}
                  onChange={(e) =>
                    setForm({ ...form, migraine_days_per_month: Number(e.target.value) })
                  }
                  className="input-field py-2"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  ['motor_weakness', 'Motor weakness / one-sided limpness'],
                  ['Diplopia', 'Double vision (diplopia)'],
                  ['Conscience', 'Reduced consciousness / confusion'],
                  ['thunderclap_onset', 'Thunderclap onset (< 1 min peak)'],
                  ['monocular_visual_loss', 'Monocular (one-eye) visual loss'],
                  ['fever_stiff_neck', 'Fever with stiff neck'],
                ] as [keyof SymptomInput, string][]
              ).map(([key, label]) => {
                const active = Boolean(form[key]);
                return (
                  <button
                    type="button"
                    key={key}
                    onClick={() => toggle(key)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border transition text-left ${
                      active
                        ? 'bg-rose-50 border-rose-300 text-rose-800'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {active ? '⚠ ' : '+ '}
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <button type="submit" disabled={running} className="btn-primary w-full py-3">
            <Stethoscope className="w-4 h-4" />
            {running ? t('classify.analyzing') : t('classify.runBtn')}
          </button>
        </form>

        {/* Results pane */}
        <div className="xl:col-span-5 space-y-5">
          {!result ? (
            <div className="card p-8 text-center text-slate-500 space-y-3">
              <Sparkles className="w-10 h-10 text-indigo-400 mx-auto" />
              <div className="font-semibold text-slate-800">Ready to run hybrid analysis</div>
              <p className="text-xs leading-relaxed">
                Adjust symptoms on the left and click <strong>{t('classify.runBtn')}</strong> to
                compare the trained ML model against ICHD-3 diagnostic criteria.
              </p>
            </div>
          ) : (
            <>
              {/* Reconciliation Banner */}
              <div
                className={`rounded-2xl p-5 border space-y-2 ${
                  result.hybrid.status === 'urgent_referral'
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : result.hybrid.status === 'agreed' ||
                        result.ichd3.ichd3_subtype === 'No migraine / Normal'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  {result.hybrid.status === 'urgent_referral' ? (
                    <AlertOctagon className="w-5 h-5 text-rose-600" />
                  ) : result.hybrid.status === 'agreed' ||
                    result.ichd3.ichd3_subtype === 'No migraine / Normal' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-600" />
                  )}
                  {result.hybrid.status === 'urgent_referral'
                    ? t('classify.urgentBanner')
                    : result.ichd3.ichd3_subtype === 'No migraine / Normal'
                      ? 'Normal — No Migraine Symptoms'
                      : result.hybrid.status === 'agreed'
                        ? t('classify.agreedBanner')
                        : result.hybrid.status === 'rule_override'
                          ? t('classify.overrideBanner')
                          : t('classify.mismatchBanner')}
                </div>
                <div className="text-xl font-extrabold tracking-tight">
                  {result.hybrid.final_label}
                </div>
                <p className="text-xs leading-relaxed opacity-90">{result.hybrid.summary}</p>
                {result.ichd3.red_flags.length > 0 && (
                  <ul className="mt-2 space-y-1 text-xs font-semibold list-disc list-inside">
                    {result.ichd3.red_flags.map((rf) => (
                      <li key={rf}>{rf}</li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Side-by-side ML & ICHD-3 */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="card p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                    <Cpu className="w-3.5 h-3.5" />
                    {t('classify.mlResult')}
                  </div>
                  <div className="font-bold text-slate-900 text-sm">{result.ml.predicted_subtype}</div>
                  <div className="text-xs text-slate-500">
                    Confidence: <strong>{(result.ml.confidence * 100).toFixed(1)}%</strong>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Source: {result.ml.source === 'fastapi' ? 'FastAPI (.pkl)' : 'Local fallback'}
                  </div>
                </div>

                <div className="card p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-600">
                    <Stethoscope className="w-3.5 h-3.5" />
                    {t('classify.ichd3Result')}
                  </div>
                  <div className="font-bold text-slate-900 text-sm">{result.ichd3.ichd3_subtype}</div>
                  <div className="text-xs text-slate-500 font-semibold">{result.ichd3.ichd3_code}</div>
                  <div className="text-[11px] text-slate-500">
                    Pain traits: {result.ichd3.criteria.pain_traits_count}/4 · Aura:{' '}
                    {result.ichd3.criteria.has_typical_aura ? t('common.yes') : t('common.no')}
                  </div>
                </div>
              </div>

              {/* Probability chart */}
              <div className="card p-5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Top ML Class Probabilities (%)
                </div>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={probData} layout="vertical" margin={{ left: 10, right: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                      <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11 }} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={120}
                        tick={{ fontSize: 10, fill: '#334155' }}
                      />
                      <Tooltip />
                      <Bar dataKey="pct" fill="#4f46e5" radius={[0, 6, 6, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Precautions */}
              <div className="card p-5 space-y-3">
                <div className="text-sm font-bold text-slate-900">{t('classify.precautions')}</div>
                <ul className="space-y-2 text-xs text-slate-700 leading-relaxed list-disc list-inside">
                  {result.hybrid.precautions.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>

                <button
                  type="button"
                  onClick={handleSaveAttack}
                  disabled={saved}
                  className="btn-primary w-full mt-2"
                >
                  {saved ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      {t('classify.savedAttack')}
                    </>
                  ) : (
                    t('classify.saveAttackBtn')
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
