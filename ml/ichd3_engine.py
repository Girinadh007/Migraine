"""
Step 2: ICHD-3 Hybrid Rule Engine (Python mirror of web/src/lib/ichd3Engine.ts)
Encodes core diagnostic boolean rules from the International Classification
of Headache Disorders, 3rd Edition (ICHD-3) plus urgent red-flag detection.
"""

from __future__ import annotations

from typing import Any


def evaluate_ichd3(features: dict[str, Any], extras: dict[str, Any] | None = None) -> dict[str, Any]:
    extras = extras or {}

    duration = int(features.get("Duration", 1))          # 1: <1 day (4-24h), 2: 1-2d (24-48h), 3: 2-3d (48-72h)
    frequency = int(features.get("Frequency", 1))        # attacks/month (1..8+)
    location = int(features.get("Location", 1))          # 0: none, 1: unilateral, 2: bilateral
    character = int(features.get("Character", 1))        # 0: none, 1: throbbing/pulsating, 2: constant/pressing
    intensity = int(features.get("Intensity", 2))        # 0: none, 1: mild, 2: moderate, 3: severe
    nausea = bool(features.get("Nausea", 0))
    vomit = bool(features.get("Vomit", 0))
    phonophobia = bool(features.get("Phonophobia", 0))
    photophobia = bool(features.get("Photophobia", 0))
    visual = int(features.get("Visual", 0))              # 0..4
    sensory = int(features.get("Sensory", 0))            # 0..2
    dysphasia = bool(features.get("Dysphasia", 0))
    dysarthria = bool(features.get("Dysarthria", 0))
    vertigo = bool(features.get("Vertigo", 0))
    tinnitus = bool(features.get("Tinnitus", 0))
    hypoacusis = bool(features.get("Hypoacusis", 0))
    diplopia = bool(features.get("Diplopia", 0))
    defect = bool(features.get("Defect", 0))             # visual field defect / monocular
    conscience = bool(features.get("Conscience", 0))     # reduced/altered consciousness
    paresthesia = bool(features.get("Paresthesia", 0))
    dpf = bool(features.get("DPF", 0))                   # family history

    # Extended ICHD-3 fields not in the 400-row CSV
    aggravated_by_activity = bool(extras.get("aggravated_by_activity", True))
    thunderclap_onset = bool(extras.get("thunderclap_onset", False))
    motor_weakness = bool(extras.get("motor_weakness", False))
    monocular_visual_loss = bool(extras.get("monocular_visual_loss", False))
    headache_days_per_month = int(extras.get("headache_days_per_month", frequency))
    migraine_days_per_month = int(extras.get("migraine_days_per_month", frequency))
    fever_stiff_neck = bool(extras.get("fever_stiff_neck", False))
    age = int(features.get("Age", 30))
    new_onset_over_50 = bool(extras.get("new_onset_over_50", False))

    # 1. Urgent red-flag screen (never force a benign migraine label)
    red_flags: list[str] = []
    if thunderclap_onset:
        red_flags.append("Thunderclap onset (peaks in < 1 min — rule out subarachnoid hemorrhage)")
    if conscience:
        red_flags.append("Reduced or altered level of consciousness")
    if diplopia:
        red_flags.append("Double vision (diplopia) — brainstem/cranial nerve evaluation needed")
    if motor_weakness:
        red_flags.append("Motor weakness / hemiparesis — urgent stroke vs hemiplegic migraine evaluation")
    if fever_stiff_neck:
        red_flags.append("Fever with neck stiffness — urgent CNS infection rule-out")
    if new_onset_over_50 and age >= 50:
        red_flags.append("New-onset headache at age ≥ 50 — secondary causes must be excluded")
    if dysarthria and (vertigo or tinnitus or hypoacusis):
        red_flags.append("Combined brainstem deficits (dysarthria with vertigo/auditory loss)")

    # 2. Core ICHD-3 Criterion B–D booleans (Migraine without aura, 1.1)
    criterion_duration = duration in (1, 2, 3)
    pain_traits = sum([
        location == 1,          # unilateral
        character == 1,         # pulsating / throbbing
        intensity >= 2,         # moderate to severe
        aggravated_by_activity, # aggravated by routine physical activity
    ])
    criterion_pain = pain_traits >= 2
    criterion_associated = (nausea or vomit) or (photophobia and phonophobia)
    meets_migraine_headache = criterion_duration and criterion_pain and criterion_associated

    has_typical_aura = visual > 0 or sensory > 0 or dysphasia
    brainstem_symptoms = sum([dysarthria, vertigo, tinnitus, hypoacusis, diplopia, conscience])
    has_headache = intensity >= 1 or location > 0 or character > 0

    # 3. Rule-based subtype determination
    if not has_headache and not has_typical_aura and not nausea and not vomit and not photophobia and not phonophobia and brainstem_symptoms == 0 and not motor_weakness and not monocular_visual_loss and not paresthesia and not defect:
        subtype = "No migraine / Normal"
        code = "Normal Screen"
        confidence = "rule_match"
        rationale = "No headache pain, aura, nausea/vomiting, photophobia/phonophobia, or neurological deficits reported."
    elif monocular_visual_loss and meets_migraine_headache:
        subtype = "Retinal migraine"
        code = "ICHD-3 1.2.4"
        confidence = "rule_match"
        rationale = "Reversible monocular visual disturbance/loss accompanying migraine headache criteria."
    elif headache_days_per_month >= 15 and migraine_days_per_month >= 8:
        subtype = "Chronic migraine"
        code = "ICHD-3 1.3"
        confidence = "rule_match"
        rationale = "Headache on ≥ 15 days/month with migraine features on ≥ 8 days/month."
    elif (motor_weakness or paresthesia or defect) and has_typical_aura and dpf:
        subtype = "Familial hemiplegic migraine"
        code = "ICHD-3 1.2.3.1"
        confidence = "rule_match"
        rationale = "Aura with motor/paresthetic deficit and positive family history (DPF = 1)."
    elif (motor_weakness or paresthesia or defect) and has_typical_aura and not dpf:
        subtype = "Sporadic hemiplegic migraine"
        code = "ICHD-3 1.2.3.2"
        confidence = "rule_match"
        rationale = "Aura with motor/paresthetic deficit and no family history (DPF = 0)."
    elif brainstem_symptoms >= 2 and (has_typical_aura or meets_migraine_headache):
        subtype = "Basilar-type aura"
        code = "ICHD-3 1.2.2"
        confidence = "rule_match"
        rationale = "Two or more brainstem symptoms (dysarthria, vertigo, tinnitus, hypoacusis, diplopia, altered consciousness)."
    elif has_typical_aura and meets_migraine_headache:
        subtype = "Typical aura with migraine"
        code = "ICHD-3 1.2.1.1"
        confidence = "rule_match"
        rationale = "Reversible visual/sensory/speech aura paired with headache meeting ICHD-3 B–D criteria."
    elif has_typical_aura and (not has_headache or intensity == 0):
        subtype = "Typical aura without migraine"
        code = "ICHD-3 1.2.1.2"
        confidence = "rule_match"
        rationale = "Reversible visual/sensory/speech aura without qualifying migraine headache pain."
    elif meets_migraine_headache and not has_typical_aura:
        subtype = "Migraine without aura"
        code = "ICHD-3 1.1"
        confidence = "rule_match"
        rationale = "Duration 4–72h, ≥ 2 characteristic pain traits, plus nausea/vomiting or photophobia+phonophobia."
    else:
        subtype = "Other"
        code = "ICHD-3 Unclassified / Needs Review"
        confidence = "uncertain"
        rationale = "Symptoms do not cleanly satisfy a single primary ICHD-3 migraine subtype."

    return {
        "ichd3_subtype": subtype,
        "ichd3_code": code,
        "confidence": confidence,
        "rationale": rationale,
        "urgent_red_flag": len(red_flags) > 0,
        "red_flags": red_flags,
        "criteria": {
            "duration_4_to_72h": criterion_duration,
            "pain_traits_count": pain_traits,
            "pain_traits_met": criterion_pain,
            "associated_symptoms_met": criterion_associated,
            "has_typical_aura": has_typical_aura,
            "brainstem_symptoms_count": brainstem_symptoms,
            "meets_migraine_headache": meets_migraine_headache,
        },
    }


def reconcile_hybrid(
    ml_subtype: str,
    ml_confidence: float,
    ichd3_result: dict[str, Any],
) -> dict[str, Any]:
    """Combine ML prediction and ICHD-3 rule checker safely."""
    rule_subtype = ichd3_result["ichd3_subtype"]
    red_flags = ichd3_result["red_flags"]

    if red_flags:
        return {
            "status": "urgent_referral",
            "final_label": "Urgent Medical Evaluation Recommended",
            "agreement": False,
            "summary": "Rare neurological or red-flag features detected. Do not rely on an automated migraine label; seek urgent clinical evaluation.",
        }

    # Subtypes not in the 400-row CSV (Normal / Chronic / Retinal) defer to ICHD-3 rules
    if rule_subtype in ("No migraine / Normal", "Chronic migraine", "Retinal migraine"):
        summary_msg = (
            "No migraine symptoms or neurological red flags detected. Stay hydrated, keep regular sleep, and log daily check-ins for tracking."
            if rule_subtype == "No migraine / Normal"
            else f"ICHD-3 criteria identify {rule_subtype}, which is outside the 7-class ML training dataset."
        )
        return {
            "status": "rule_override",
            "final_label": rule_subtype,
            "agreement": False,
            "summary": summary_msg,
        }

    if ml_subtype == rule_subtype:
        return {
            "status": "agreed",
            "final_label": ml_subtype,
            "agreement": True,
            "summary": f"ML model ({ml_confidence * 100:.1f}%) and ICHD-3 rules agree on {ml_subtype}.",
        }

    return {
        "status": "review_mismatch",
        "final_label": rule_subtype if ichd3_result["confidence"] == "rule_match" else ml_subtype,
        "agreement": False,
        "summary": (
            f"ML predicted '{ml_subtype}' ({ml_confidence * 100:.1f}%), while ICHD-3 rules indicated "
            f"'{rule_subtype}'. Confirm with a neurologist if atypical symptoms persist."
        ),
    }
