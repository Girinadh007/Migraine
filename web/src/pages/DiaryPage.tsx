import { Download, FileText } from 'lucide-react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { computeMOHStatus } from '../lib/openFda';
import { exportMigrainePDF } from '../lib/pdfReport';

export function DiaryPage() {
  const { t } = useTranslation();
  const { user, attacks, dailyLogs, meds, logEvent } = useApp();
  const moh = useMemo(() => computeMOHStatus(meds), [meds]);

  const handleExport = async () => {
    if (!user) return;
    exportMigrainePDF(user, attacks, meds, moh, {
      title: t('diary.pdfTitle'),
      patient: t('diary.pdfPatient'),
      subtype: t('diary.pdfSubtype'),
      attacksHeader: t('diary.pdfAttacksHeader'),
      medsHeader: t('diary.pdfMedsHeader'),
      mohSummary: t('diary.pdfMohSummary'),
      generatedOn: t('diary.pdfGeneratedOn'),
    });
    await logEvent('pdf_export', { attacks_count: attacks.length });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            {t('diary.title')}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{t('diary.subtitle')}</p>
        </div>

        <button onClick={handleExport} className="btn-primary">
          <Download className="w-4 h-4" />
          {t('diary.exportPdf')}
        </button>
      </div>

      {/* Attack History */}
      <div className="card p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <FileText className="w-4 h-4 text-indigo-600" />
          {t('diary.attackHistory')} ({attacks.length})
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="pb-2.5 pr-4">Date</th>
                <th className="pb-2.5 pr-4">Subtype</th>
                <th className="pb-2.5 pr-4">ICHD-3</th>
                <th className="pb-2.5 pr-4">Duration</th>
                <th className="pb-2.5 pr-4">Intensity</th>
                <th className="pb-2.5">Hybrid Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attacks.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-medium text-slate-700 whitespace-nowrap">
                    {a.started_at.slice(0, 10)}
                  </td>
                  <td className="py-3 pr-4 font-semibold text-slate-900">
                    {a.ichd3_subtype || a.ml_subtype}
                  </td>
                  <td className="py-3 pr-4 text-xs font-medium text-slate-600">
                    {a.ichd3_code || '-'}
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{a.duration_hours}h</td>
                  <td className="py-3 pr-4 text-slate-600">{a.intensity}/3</td>
                  <td className="py-3">
                    <span
                      className={`badge ${
                        a.hybrid_status === 'agreed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : a.hybrid_status === 'urgent_referral'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {a.hybrid_status || 'logged'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily Wellness Logs */}
      <div className="card p-6 space-y-4">
        <h2 className="text-base font-bold text-slate-900">
          {t('diary.dailyLogsTitle')} ({dailyLogs.length})
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="pb-2.5 pr-4">Date</th>
                <th className="pb-2.5 pr-4">Sleep</th>
                <th className="pb-2.5 pr-4">Stress</th>
                <th className="pb-2.5 pr-4">Hydration</th>
                <th className="pb-2.5 pr-4">Δ6h / Δ24h hPa</th>
                <th className="pb-2.5">PM2.5</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dailyLogs.slice(0, 14).map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4 font-medium text-slate-800 whitespace-nowrap">
                    {l.log_date}
                  </td>
                  <td className="py-2.5 pr-4 text-slate-600">{l.sleep_hours}h</td>
                  <td className="py-2.5 pr-4 text-slate-600">{l.stress_level}/10</td>
                  <td className="py-2.5 pr-4 text-slate-600">{l.hydration_liters}L</td>
                  <td className="py-2.5 pr-4 text-slate-600">
                    {l.pressure_delta_6h ?? '-'} / {l.pressure_delta_24h ?? '-'}
                  </td>
                  <td className="py-2.5 text-slate-600">{l.pm2_5 ?? '-'} µg/m³</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
