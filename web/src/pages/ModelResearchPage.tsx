import { Award, BarChart3, Database, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';
import benchmarkData from '../data/benchmarkMetrics.json';

const SHORT_CLASSES: Record<string, string> = {
  'Typical aura with migraine': 'Typ. w/ Mig',
  'Typical aura without migraine': 'Typ. w/o Mig',
  'Migraine without aura': 'Without Aura',
  'Familial hemiplegic migraine': 'Fam. Hemip.',
  'Sporadic hemiplegic migraine': 'Spo. Hemip.',
  'Basilar-type aura': 'Basilar',
  Other: 'Other',
};

export function ModelResearchPage() {
  const { t } = useTranslation();
  const { user } = useApp();

  if (user?.role !== 'admin') {
    return (
      <div className="card p-12 text-center space-y-3 max-w-lg mx-auto my-12">
        <Lock className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-xl font-bold text-slate-900">Admin Access Required</h2>
        <p className="text-sm text-slate-500">{t('admin.accessDenied')}</p>
      </div>
    );
  }

  const bestEntry = benchmarkData.models.find((m) => m.model === benchmarkData.best_model);
  const comparisonRows = benchmarkData.models.map((m) => ({
    name: m.model.replace(' (Class-Weighted', '\n(CW').replace(' (Balanced + SMOTE)', '\n(SMOTE)'),
    short: m.model.split(' (')[0] + (m.uses_smote ? ' + SMOTE' : ' (Base)'),
    cvMacroF1: Number((m.cv_5fold_macro_f1_mean * 100).toFixed(1)),
    testMacroF1: Number((m.test.macro_f1 * 100).toFixed(1)),
    accuracy: Number((m.test.accuracy * 100).toFixed(1)),
  }));

  const distRows = Object.entries(benchmarkData.dataset.class_distribution).map(([k, v]) => ({
    name: SHORT_CLASSES[k] || k,
    count: v.count,
    pct: v.percentage,
  }));

  const topFeatures = benchmarkData.feature_importances.slice(0, 10).map((f) => ({
    feature: f.feature,
    importance: Number((f.importance * 100).toFixed(1)),
  }));

  const cm = bestEntry?.confusion_matrix ?? [];
  const maxCell = Math.max(1, ...cm.flat());

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            ML Benchmark & Research Paper Metrics
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {benchmarkData.dataset.name} · DOI: {benchmarkData.dataset.doi}
          </p>
        </div>
        <span className="badge bg-indigo-100 text-indigo-800 px-3 py-1.5 text-xs">
          <Award className="w-4 h-4" />
          Exported: {benchmarkData.best_model}
        </span>
      </div>

      {/* Dataset KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-5">
          <div className="text-xs text-slate-500 font-semibold uppercase">Dataset Size</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {benchmarkData.dataset.rows} rows
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {benchmarkData.dataset.train_rows} train / {benchmarkData.dataset.test_rows} test (80/20)
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs text-slate-500 font-semibold uppercase">Features Used</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {benchmarkData.dataset.features_used}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Dropped constant: {benchmarkData.dataset.dropped_constant_columns.join(', ')}
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs text-slate-500 font-semibold uppercase">Best Test Macro F1</div>
          <div className="text-2xl font-extrabold text-indigo-600 mt-1">
            {(benchmarkData.best_metrics.macro_f1 * 100).toFixed(2)}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Accuracy: {(benchmarkData.best_metrics.accuracy * 100).toFixed(2)}%
          </div>
        </div>
        <div className="card p-5">
          <div className="text-xs text-slate-500 font-semibold uppercase">Best 5-Fold CV Macro F1</div>
          <div className="text-2xl font-extrabold text-teal-600 mt-1">
            {(
              Math.max(...benchmarkData.models.map((m) => m.cv_5fold_macro_f1_mean)) * 100
            ).toFixed(2)}
            %
          </div>
          <div className="text-xs text-slate-500 mt-1">DNN / MLP (SMOTE) inside CV</div>
        </div>
      </div>

      {/* Model comparison chart */}
      <div className="card p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-indigo-600" />
          5-Fold CV Macro F1 vs Test Macro F1 vs Accuracy (%)
        </h2>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={comparisonRows} margin={{ bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="short" tick={{ fontSize: 10, fill: '#334155' }} interval={0} angle={-12} textAnchor="end" />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Legend wrapperStyle={{ paddingTop: 10 }} />
              <Bar dataKey="cvMacroF1" name="5-Fold CV Macro F1 %" fill="#14b8a6" radius={[5, 5, 0, 0]} />
              <Bar dataKey="testMacroF1" name="Test Macro F1 %" fill="#4f46e5" radius={[5, 5, 0, 0]} />
              <Bar dataKey="accuracy" name="Test Accuracy %" fill="#94a3b8" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Class distribution + Top feature importances */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="card p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-4 h-4 text-rose-500" />
            Class Imbalance (400 Patients)
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={distRows} layout="vertical" margin={{ left: 12, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Bar dataKey="count" name="Patients" fill="#6366f1" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Top 10 Clinical Feature Importances (%)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topFeatures} layout="vertical" margin={{ left: 12, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="feature" width={92} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Bar dataKey="importance" name="Importance %" fill="#0ea5e9" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Benchmark Table + Confusion Matrix */}
      <div className="card p-6 space-y-4 overflow-x-auto">
        <h2 className="text-base font-bold text-slate-900">Full Benchmark Table (Copy-ready for Paper)</h2>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <th className="pb-2.5 pr-4">Model</th>
              <th className="pb-2.5 pr-3">SMOTE</th>
              <th className="pb-2.5 pr-3">5-Fold CV Macro F1</th>
              <th className="pb-2.5 pr-3">Test Macro F1</th>
              <th className="pb-2.5 pr-3">Precision</th>
              <th className="pb-2.5 pr-3">Recall</th>
              <th className="pb-2.5">Accuracy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {benchmarkData.models.map((m) => (
              <tr
                key={m.model}
                className={m.model === benchmarkData.best_model ? 'bg-indigo-50/60 font-semibold' : ''}
              >
                <td className="py-2.5 pr-4 text-slate-900">{m.model}</td>
                <td className="py-2.5 pr-3 text-slate-600">{m.uses_smote ? 'Yes' : 'No'}</td>
                <td className="py-2.5 pr-3 text-teal-700">
                  {m.cv_5fold_macro_f1_mean.toFixed(4)} ± {m.cv_5fold_macro_f1_std.toFixed(4)}
                </td>
                <td className="py-2.5 pr-3 text-indigo-700">{m.test.macro_f1.toFixed(4)}</td>
                <td className="py-2.5 pr-3 text-slate-700">{m.test.macro_precision.toFixed(4)}</td>
                <td className="py-2.5 pr-3 text-slate-700">{m.test.macro_recall.toFixed(4)}</td>
                <td className="py-2.5 text-slate-700">{m.test.accuracy.toFixed(4)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Confusion matrix heatmap */}
      <div className="card p-6 space-y-4 overflow-x-auto">
        <h2 className="text-base font-bold text-slate-900">
          Confusion Matrix — {benchmarkData.best_model} (Test Fold, n = 80)
        </h2>
        <table className="border-collapse text-xs">
          <thead>
            <tr>
              <th className="p-2 text-left text-slate-400">True \ Pred</th>
              {benchmarkData.classes.map((c) => (
                <th key={c} className="p-2 text-center font-semibold text-slate-600 whitespace-nowrap">
                  {SHORT_CLASSES[c] || c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cm.map((row, ri) => (
              <tr key={benchmarkData.classes[ri]}>
                <td className="p-2 font-semibold text-slate-700 whitespace-nowrap">
                  {SHORT_CLASSES[benchmarkData.classes[ri]] || benchmarkData.classes[ri]}
                </td>
                {row.map((val, ci) => {
                  const alpha = val === 0 ? 0.04 : 0.14 + (val / maxCell) * 0.78;
                  return (
                    <td
                      key={ci}
                      className="p-2.5 text-center font-bold border border-white rounded"
                      style={{
                        backgroundColor: `rgba(79, 70, 229, ${alpha})`,
                        color: alpha > 0.5 ? '#ffffff' : '#1e293b',
                      }}
                    >
                      {val}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
