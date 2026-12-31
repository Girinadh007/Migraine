import type {
  HybridClassificationResult,
  ICHD3Result,
  MLPredictionResult,
  SymptomInput,
} from '../types';

export const SUBTYPE_PRECAUTIONS: Record<string, string[]> = {
  'No migraine / Normal': [
    'No migraine symptoms detected today — keep logging daily sleep, hydration, and stress to help personalize your baseline.',
    'Maintain steady hydration (2–2.5L/day), consistent sleep (7–8.5h), and regular meals.',
    'If new headache pain, visual aura, or neurological changes appear later, run a fresh symptom check.',
  ],
  'Typical aura with migraine': [
    'Pause driving or hazardous tasks until visual/sensory aura fully resolves (typically 5–60 min).',
    'Move to a quiet, dimly lit room and hydrate; consider prescribed acute therapy at headache onset.',
    'Note whether aura duration exceeds 60 minutes or presents with new symptoms — consult a neurologist if so.',
  ],
  'Typical aura without migraine': [
    'Rest in a calm environment and record aura duration and visual pattern in your diary.',
    'Avoid bright flickering screens until symptoms resolve completely.',
    'First-time silent aura over age 40 warrants a medical checkup to exclude TIA or ocular causes.',
  ],
  'Migraine without aura': [
    'Take your prescribed acute medication early while pain is mild-to-moderate, staying within monthly MOH limits.',
    'Apply a cold compress, reduce noise/light exposure, and maintain electrolyte hydration.',
    'Review sleep, hydration, and barometric pressure triggers if frequency exceeds 4 attacks/month.',
  ],
  'Familial hemiplegic migraine': [
    'Seek prompt evaluation for any new or prolonged motor weakness to rule out stroke.',
    'Triptans and ergotamines are generally avoided/cautioned in hemiplegic migraine — confirm safe acute options with a neurologist.',
    'Share family history and genetic testing options with your headache specialist.',
  ],
  'Sporadic hemiplegic migraine': [
    'Treat sudden one-sided weakness as a medical emergency until stroke or vascular causes are excluded.',
    'Avoid triptans/ergots unless explicitly cleared by a specialist neurologist.',
    'Keep a detailed log of limb weakness duration and recovery phase for specialist review.',
  ],
  'Basilar-type aura': [
    'Sit or lie down immediately to prevent falls during vertigo, double vision, or balance disturbance.',
    'Discuss safe acute medications with a neurologist (vasoconstrictors like triptans are typically avoided).',
    'Seek urgent care if confusion, slurred speech, or reduced consciousness persists.',
  ],
  'Chronic migraine': [
    'You meet the ≥15 headache days/month pattern (≥8 migraine days). Preventive therapy evaluation is strongly recommended.',
    'Audit acute painkiller use closely to prevent Medication Overuse Headache (MOH).',
    'Export your 30-day PDF report to share with a neurologist for preventive planning.',
  ],
  'Retinal migraine': [
    'Monocular (one-eye) vision loss requires urgent ophthalmology/neurology review to exclude vascular occlusion.',
    'Document which eye is affected, exact duration, and complete recovery between attacks.',
    'Avoid triggers and review vascular risk factors with your physician.',
  ],
  Other: [
    'Your symptom pattern does not match a single classic migraine subtype cleanly.',
    'Track onset, duration, and triggers across several episodes and consult a physician for accurate diagnosis.',
  ],
};

export function evaluateICHD3(input: SymptomInput): ICHD3Result {
  const red_flags: string[] = [];

  if (input.thunderclap_onset) {
    red_flags.push('Thunderclap onset (peaks in < 1 min — rule out subarachnoid hemorrhage)');
  }
  if (input.Conscience === 1) {
    red_flags.push('Reduced or altered level of consciousness');
  }
  if (input.Diplopia === 1) {
    red_flags.push('Double vision (diplopia) — brainstem/cranial nerve evaluation needed');
  }
  if (input.motor_weakness) {
    red_flags.push('Motor weakness / hemiparesis — urgent stroke vs hemiplegic migraine evaluation');
  }
  if (input.fever_stiff_neck) {
    red_flags.push('Fever with neck stiffness — urgent CNS infection rule-out');
  }
  if (input.new_onset_over_50 && input.Age >= 50) {
    red_flags.push('New-onset headache at age ≥ 50 — secondary causes must be excluded');
  }
  if (input.Dysarthria === 1 && (input.Vertigo === 1 || input.Tinnitus === 1 || input.Hypoacusis === 1)) {
    red_flags.push('Combined brainstem deficits (dysarthria with vertigo/auditory loss)');
  }

  // Core ICHD-3 Criterion B–D boolean checks
  const duration_4_to_72h = input.Duration >= 1 && input.Duration <= 3;
  const pain_traits_count = [
    input.Location === 1,
    input.Character === 1,
    input.Intensity >= 2,
    input.aggravated_by_activity,
  ].filter(Boolean).length;
  const pain_traits_met = pain_traits_count >= 2;
  const associated_symptoms_met =
    input.Nausea === 1 || input.Vomit === 1 || (input.Photophobia === 1 && input.Phonophobia === 1);
  const meets_migraine_headache = duration_4_to_72h && pain_traits_met && associated_symptoms_met;

  const has_typical_aura = input.Visual > 0 || input.Sensory > 0 || input.Dysphasia === 1;
  const brainstem_symptoms_count = [
    input.Dysarthria === 1,
    input.Vertigo === 1,
    input.Tinnitus === 1,
    input.Hypoacusis === 1,
    input.Diplopia === 1,
    input.Conscience === 1,
  ].filter(Boolean).length;
  const has_headache = input.Intensity >= 1 || input.Location > 0 || input.Character > 0;

  let ichd3_subtype = 'Other';
  let ichd3_code = 'ICHD-3 Unclassified';
  let confidence: 'rule_match' | 'uncertain' = 'uncertain';
  let rationale = 'Symptoms do not cleanly satisfy a single primary ICHD-3 migraine subtype.';

  if (
    !has_headache &&
    !has_typical_aura &&
    input.Nausea === 0 &&
    input.Vomit === 0 &&
    input.Photophobia === 0 &&
    input.Phonophobia === 0 &&
    brainstem_symptoms_count === 0 &&
    !input.motor_weakness &&
    !input.monocular_visual_loss &&
    input.Paresthesia === 0 &&
    input.Defect === 0
  ) {
    ichd3_subtype = 'No migraine / Normal';
    ichd3_code = 'Normal Screen';
    confidence = 'rule_match';
    rationale = 'No headache pain, aura, nausea/vomiting, light/sound sensitivity, or neurological deficits reported.';
  } else if (input.monocular_visual_loss && meets_migraine_headache) {
    ichd3_subtype = 'Retinal migraine';
    ichd3_code = 'ICHD-3 1.2.4';
    confidence = 'rule_match';
    rationale = 'Reversible monocular visual disturbance/loss accompanying migraine headache criteria.';
  } else if (input.headache_days_per_month >= 15 && input.migraine_days_per_month >= 8) {
    ichd3_subtype = 'Chronic migraine';
    ichd3_code = 'ICHD-3 1.3';
    confidence = 'rule_match';
    rationale = 'Headache on ≥ 15 days/month with migraine features on ≥ 8 days/month.';
  } else if ((input.motor_weakness || input.Paresthesia === 1 || input.Defect === 1) && has_typical_aura && input.DPF === 1) {
    ichd3_subtype = 'Familial hemiplegic migraine';
    ichd3_code = 'ICHD-3 1.2.3.1';
    confidence = 'rule_match';
    rationale = 'Aura with motor/paresthetic deficit and positive family history (DPF = 1).';
  } else if ((input.motor_weakness || input.Paresthesia === 1 || input.Defect === 1) && has_typical_aura && input.DPF === 0) {
    ichd3_subtype = 'Sporadic hemiplegic migraine';
    ichd3_code = 'ICHD-3 1.2.3.2';
    confidence = 'rule_match';
    rationale = 'Aura with motor/paresthetic deficit and no family history (DPF = 0).';
  } else if (brainstem_symptoms_count >= 2 && (has_typical_aura || meets_migraine_headache)) {
    ichd3_subtype = 'Basilar-type aura';
    ichd3_code = 'ICHD-3 1.2.2';
    confidence = 'rule_match';
    rationale = 'Two or more brainstem symptoms (dysarthria, vertigo, tinnitus, hypoacusis, diplopia, altered consciousness).';
  } else if (has_typical_aura && meets_migraine_headache) {
    ichd3_subtype = 'Typical aura with migraine';
    ichd3_code = 'ICHD-3 1.2.1.1';
    confidence = 'rule_match';
    rationale = 'Reversible visual/sensory/speech aura paired with headache meeting ICHD-3 B–D criteria.';
  } else if (has_typical_aura && (!has_headache || input.Intensity === 0)) {
    ichd3_subtype = 'Typical aura without migraine';
    ichd3_code = 'ICHD-3 1.2.1.2';
    confidence = 'rule_match';
    rationale = 'Reversible visual/sensory/speech aura without qualifying migraine headache pain.';
  } else if (meets_migraine_headache && !has_typical_aura) {
    ichd3_subtype = 'Migraine without aura';
    ichd3_code = 'ICHD-3 1.1';
    confidence = 'rule_match';
    rationale = 'Duration 4–72h, ≥ 2 characteristic pain traits, plus nausea/vomiting or photophobia+phonophobia.';
  }

  return {
    ichd3_subtype,
    ichd3_code,
    confidence,
    rationale,
    urgent_red_flag: red_flags.length > 0,
    red_flags,
    criteria: {
      duration_4_to_72h,
      pain_traits_count,
      pain_traits_met,
      associated_symptoms_met,
      has_typical_aura,
      brainstem_symptoms_count,
      meets_migraine_headache,
    },
  };
}

/** Local JS fallback classifier used when FastAPI backend is offline */
function localMLFallback(input: SymptomInput): MLPredictionResult {
  const scores: Record<string, number> = {
    'Typical aura with migraine': 0.5,
    'Migraine without aura': 0.4,
    'Typical aura without migraine': 0.1,
    'Familial hemiplegic migraine': 0.08,
    'Sporadic hemiplegic migraine': 0.06,
    'Basilar-type aura': 0.06,
    Other: 0.08,
  };

  const hasAura = input.Visual > 0 || input.Sensory > 0 || input.Dysphasia === 1;
  const hasPain = input.Intensity >= 1;
  const brainstem =
    input.Vertigo + input.Tinnitus + input.Hypoacusis + input.Diplopia + input.Dysarthria + input.Conscience;

  if (hasAura && hasPain) scores['Typical aura with migraine'] += 3.2;
  if (!hasAura && hasPain && (input.Nausea || input.Photophobia || input.Phonophobia)) {
    scores['Migraine without aura'] += 3.5;
  }
  if (hasAura && input.Intensity === 0) scores['Typical aura without migraine'] += 4.0;
  if (brainstem >= 2) scores['Basilar-type aura'] += 3.8 + brainstem * 0.4;
  if ((input.Paresthesia || input.Defect || input.motor_weakness) && input.DPF === 1) {
    scores['Familial hemiplegic migraine'] += 3.6;
  }
  if ((input.Paresthesia || input.Defect || input.motor_weakness) && input.DPF === 0) {
    scores['Sporadic hemiplegic migraine'] += 3.5;
  }
  if (!hasAura && input.Intensity <= 1 && !input.Nausea) {
    scores['Other'] += 2.6;
  }

  // Softmax
  const values = Object.values(scores);
  const maxV = Math.max(...values);
  const exps = Object.fromEntries(Object.entries(scores).map(([k, v]) => [k, Math.exp(v - maxV)]));
  const sum = Object.values(exps).reduce((a, b) => a + b, 0);
  const probs = Object.fromEntries(
    Object.entries(exps)
      .map(([k, v]) => [k, Number((v / sum).toFixed(4))])
      .sort((a, b) => Number(b[1]) - Number(a[1]))
  );
  const [topLabel, topConf] = Object.entries(probs)[0];

  return {
    model: 'Local Clinical Fallback (start FastAPI for trained .pkl)',
    predicted_subtype: topLabel,
    confidence: Number(topConf),
    probabilities: probs,
    source: 'local-fallback',
  };
}

export async function runHybridClassification(input: SymptomInput): Promise<HybridClassificationResult> {
  const apiUrl = import.meta.env.VITE_ML_API_URL || 'https://migraine-wgak.onrender.com';
  const ichd3 = evaluateICHD3(input);
  let ml: MLPredictionResult | null = null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`${apiUrl}/classify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = await res.json();
      ml = { ...data.ml, source: 'fastapi' };
    }
  } catch {
    ml = null;
  }

  if (!ml) {
    ml = localMLFallback(input);
  }

  const ruleSubtype = ichd3.ichd3_subtype;

  if (ichd3.red_flags.length > 0) {
    return {
      ml,
      ichd3,
      hybrid: {
        status: 'urgent_referral',
        final_label: 'Urgent Medical Evaluation Recommended',
        agreement: false,
        summary:
          'Rare neurological or red-flag features detected. Do not force an automated migraine label — seek urgent clinical evaluation.',
        precautions: [
          'Seek emergency or same-day medical evaluation, especially if symptoms are sudden, severe, or worsening.',
          'Do not drive yourself if experiencing double vision, limb weakness, vertigo, or altered alertness.',
          'Note the exact time of symptom onset and bring your NeuroGuard log for clinicians.',
        ],
      },
    };
  }

  if (
    ruleSubtype === 'No migraine / Normal' ||
    ruleSubtype === 'Chronic migraine' ||
    ruleSubtype === 'Retinal migraine'
  ) {
    return {
      ml,
      ichd3,
      hybrid: {
        status: 'rule_override',
        final_label: ruleSubtype,
        agreement: false,
        summary:
          ruleSubtype === 'No migraine / Normal'
            ? 'No migraine symptoms or neurological red flags detected. Keep logging daily check-ins to build your baseline.'
            : `ICHD-3 rules detected ${ruleSubtype}, which falls outside the 7-class ML training CSV.`,
        precautions: SUBTYPE_PRECAUTIONS[ruleSubtype] || SUBTYPE_PRECAUTIONS.Other,
      },
    };
  }

  if (ml.predicted_subtype === ruleSubtype) {
    return {
      ml,
      ichd3,
      hybrid: {
        status: 'agreed',
        final_label: ml.predicted_subtype,
        agreement: true,
        summary: `ML model (${(ml.confidence * 100).toFixed(1)}%) and ICHD-3 rules agree on ${ml.predicted_subtype}.`,
        precautions: SUBTYPE_PRECAUTIONS[ml.predicted_subtype] || SUBTYPE_PRECAUTIONS.Other,
      },
    };
  }

  const preferred = ichd3.confidence === 'rule_match' ? ruleSubtype : ml.predicted_subtype;
  return {
    ml,
    ichd3,
    hybrid: {
      status: 'review_mismatch',
      final_label: preferred,
      agreement: false,
      summary: `ML predicted "${ml.predicted_subtype}" (${(ml.confidence * 100).toFixed(1)}%), whereas ICHD-3 rules suggested "${ruleSubtype}". Confirm atypical patterns with a neurologist.`,
      precautions: SUBTYPE_PRECAUTIONS[preferred] || SUBTYPE_PRECAUTIONS.Other,
    },
  };
}
