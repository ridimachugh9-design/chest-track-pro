import math
from typing import Any, Optional
from app.models import Athlete, PerformanceWeightConfig, TelemetrySample, WorkoutSession


def compute_movement_intensity(
    accel_x: Optional[float],
    accel_y: Optional[float],
    accel_z: Optional[float],
    gyro_x: Optional[float],
    gyro_y: Optional[float],
    gyro_z: Optional[float],
) -> Optional[float]:
    """Compute normalized 0-100 movement intensity from MPU6500 accelerometer/gyroscope."""
    acc_mag = None
    if accel_x is not None and accel_y is not None and accel_z is not None:
        raw_g = math.sqrt(accel_x**2 + accel_y**2 + accel_z**2)
        # Dynamic acceleration relative to 1g (~9.81 m/s^2)
        dyn_acc = abs(raw_g - 9.81)
        acc_mag = min(100.0, (dyn_acc / 12.0) * 100.0)

    gyro_mag = None
    if gyro_x is not None and gyro_y is not None and gyro_z is not None:
        raw_gyro = math.sqrt(gyro_x**2 + gyro_y**2 + gyro_z**2)
        gyro_mag = min(100.0, (raw_gyro / 4.0) * 100.0)

    if acc_mag is None and gyro_mag is None:
        return None
    if acc_mag is not None and gyro_mag is not None:
        return round(min(100.0, 0.7 * acc_mag + 0.3 * gyro_mag), 1)
    return round(acc_mag if acc_mag is not None else gyro_mag, 1)


def _mean(values: list[float]) -> Optional[float]:
    if not values:
        return None
    return round(sum(values) / len(values), 2)


def calculate_performance_score(
    avg_hr: Optional[float],
    avg_movement: Optional[float],
    avg_breathing: Optional[float],
    avg_hrv: Optional[float],
    duration_seconds: float,
    baseline_rhr: Optional[float],
    baseline_hrv: Optional[float],
    baseline_br: Optional[float],
    weights: Optional[PerformanceWeightConfig] = None,
) -> dict[str, Any]:
    """
    Explainable EXPERIMENTAL Athlete Performance Score (0-100).
    Not clinically validated. Uses configurable weights and only incorporates available metrics.
    """
    w_hr = weights.heart_rate_weight if weights else 0.30
    w_mov = weights.movement_weight if weights else 0.25
    w_br = weights.breathing_weight if weights else 0.20
    w_hrv = weights.hrv_weight if weights else 0.15
    w_dur = weights.duration_weight if weights else 0.10

    components: dict[str, dict[str, Any]] = {}
    weighted_sum = 0.0
    total_active_weight = 0.0

    # 1. Heart rate trend component (balanced aerobic/threshold zone relative to baseline)
    if avg_hr is not None:
        ref_rhr = baseline_rhr if baseline_rhr else 65.0
        reserve_ratio = (avg_hr - ref_rhr) / max(40.0, 190.0 - ref_rhr)
        if 0.35 <= reserve_ratio <= 0.80:
            hr_score = 92.0 - abs(reserve_ratio - 0.58) * 55.0
            hr_note = "Sustained moderate-to-vigorous effort relative to baseline resting HR."
        elif reserve_ratio < 0.35:
            hr_score = 45.0 + max(0.0, reserve_ratio) * 105.0
            hr_note = "Low cardiovascular load relative to baseline."
        else:
            hr_score = max(30.0, 82.0 - (reserve_ratio - 0.80) * 140.0)
            hr_note = "Very high heart rate zone; monitor effort pacing."
        hr_score = round(max(0.0, min(100.0, hr_score)), 1)
        components["heart_rate"] = {
            "score": hr_score,
            "weight": w_hr,
            "value": round(avg_hr, 1),
            "unit": "BPM",
            "explanation": hr_note,
        }
        weighted_sum += hr_score * w_hr
        total_active_weight += w_hr

    # 2. Movement intensity component (MPU6500)
    if avg_movement is not None:
        mov_score = round(max(10.0, min(100.0, 28.0 + avg_movement * 0.82)), 1)
        if avg_movement >= 65:
            mov_note = "High dynamic movement intensity captured by IMU."
        elif avg_movement >= 30:
            mov_note = "Steady, active movement intensity profile."
        else:
            mov_note = "Low movement intensity (light activity or rest)."
        components["movement"] = {
            "score": mov_score,
            "weight": w_mov,
            "value": round(avg_movement, 1),
            "unit": "idx",
            "explanation": mov_note,
        }
        weighted_sum += mov_score * w_mov
        total_active_weight += w_mov

    # 3. Breathing efficiency component (HLK-LD2410B)
    if avg_breathing is not None:
        ref_br = baseline_br if baseline_br else 15.0
        delta = avg_breathing - ref_br
        if -2 <= delta <= 10:
            br_score = 92.0 - abs(delta - 4.0) * 3.0
            br_note = "Breathing rate within typical active range vs baseline."
        elif delta < -2:
            br_score = max(40.0, 80.0 - abs(delta) * 5.0)
            br_note = "Breathing rate below personal baseline (verify radar positioning)."
        else:
            br_score = max(25.0, 82.0 - (delta - 10.0) * 4.5)
            br_note = "Elevated breathing rate relative to personal baseline."
        br_score = round(max(0.0, min(100.0, br_score)), 1)
        components["breathing"] = {
            "score": br_score,
            "weight": w_br,
            "value": round(avg_breathing, 1),
            "unit": "br/min",
            "explanation": br_note,
        }
        weighted_sum += br_score * w_br
        total_active_weight += w_br

    # 4. HRV (RMSSD) component (AD8232 valid intervals)
    if avg_hrv is not None:
        ref_hrv = baseline_hrv if baseline_hrv else 50.0
        ratio = avg_hrv / max(10.0, ref_hrv)
        hrv_score = round(max(20.0, min(100.0, 50.0 + (ratio - 0.5) * 65.0)), 1)
        if ratio >= 0.95:
            hrv_note = "HRV (RMSSD) at or above personal baseline."
        elif ratio >= 0.75:
            hrv_note = "HRV slightly lower than baseline (common during active sessions)."
        else:
            hrv_note = "HRV noticeably below personal baseline; check ECG signal quality."
        components["hrv"] = {
            "score": hrv_score,
            "weight": w_hrv,
            "value": round(avg_hrv, 1),
            "unit": "ms",
            "explanation": hrv_note,
        }
        weighted_sum += hrv_score * w_hrv
        total_active_weight += w_hrv

    # 5. Workout duration component
    minutes = max(0.0, duration_seconds / 60.0)
    if minutes > 0:
        dur_score = round(min(100.0, 20.0 + (minutes / 45.0) * 80.0), 1)
        dur_note = f"Recorded duration: {minutes:.1f} min (reference target: 45 min)."
        components["duration"] = {
            "score": dur_score,
            "weight": w_dur,
            "value": round(minutes, 1),
            "unit": "min",
            "explanation": dur_note,
        }
        weighted_sum += dur_score * w_dur
        total_active_weight += w_dur

    overall = round(weighted_sum / total_active_weight, 1) if total_active_weight > 0 else None

    return {
        "overall_score": overall,
        "components": components,
        "active_weight_sum": round(total_active_weight, 3),
        "experimental_notice": (
            "Experimental training score calculated from prototype multi-sensor inputs. "
            "Not a clinically validated fitness measurement."
        ),
    }


def calculate_fatigue_trend(
    athlete: Optional[Athlete],
    current_hr: Optional[float],
    current_hrv: Optional[float],
    current_br: Optional[float],
    current_movement: Optional[float],
    recent_sessions: list[WorkoutSession],
    signal_quality: Optional[str] = None,
) -> dict[str, Any]:
    """
    Experimental fatigue trend indicator comparing current/recent readings against personal baseline.
    Never diagnoses fatigue or makes medical conclusions.
    """
    warnings: list[str] = []
    if signal_quality and signal_quality.lower() in {"poor", "bad", "noisy", "invalid"}:
        warnings.append(
            f"Current signal quality is '{signal_quality}'. Fatigue trend confidence is reduced."
        )

    has_baseline = bool(
        athlete
        and (
            athlete.baseline_resting_hr is not None
            or athlete.baseline_hrv_rmssd is not None
            or athlete.baseline_breathing_rate is not None
        )
    )
    if not has_baseline:
        warnings.append(
            "Personal baseline not yet established. Calibrate baseline using multiple recorded sessions."
        )

    ref_rhr = athlete.baseline_resting_hr if athlete and athlete.baseline_resting_hr else None
    ref_hrv = athlete.baseline_hrv_rmssd if athlete and athlete.baseline_hrv_rmssd else None
    ref_br = athlete.baseline_breathing_rate if athlete and athlete.baseline_breathing_rate else None

    deviations: list[dict[str, Any]] = []
    stress_points = 0.0
    factors = 0.0

    # Compare HR delta from baseline
    if current_hr is not None and ref_rhr is not None:
        pct = ((current_hr - ref_rhr) / ref_rhr) * 100.0
        # Slight elevation expected if actively moving
        mov_adj = (current_movement or 0.0) * 0.45
        adjusted_pct = max(0.0, pct - mov_adj)
        stress_points += min(100.0, adjusted_pct * 1.6)
        factors += 1.0
        deviations.append(
            {
                "metric": "Heart Rate vs Baseline RHR",
                "current": round(current_hr, 1),
                "baseline": round(ref_rhr, 1),
                "delta_pct": round(pct, 1),
                "unit": "BPM",
            }
        )

    # Compare HRV drop from baseline
    if current_hrv is not None and ref_hrv is not None:
        pct = ((current_hrv - ref_hrv) / ref_hrv) * 100.0
        drop_stress = max(0.0, -pct * 2.2)
        stress_points += min(100.0, drop_stress)
        factors += 1.2
        deviations.append(
            {
                "metric": "HRV (RMSSD) vs Baseline",
                "current": round(current_hrv, 1),
                "baseline": round(ref_hrv, 1),
                "delta_pct": round(pct, 1),
                "unit": "ms",
            }
        )

    # Compare breathing rate delta from baseline
    if current_br is not None and ref_br is not None:
        pct = ((current_br - ref_br) / ref_br) * 100.0
        br_stress = max(0.0, pct * 1.1)
        stress_points += min(100.0, br_stress)
        factors += 0.8
        deviations.append(
            {
                "metric": "Breathing Rate vs Baseline",
                "current": round(current_br, 1),
                "baseline": round(ref_br, 1),
                "delta_pct": round(pct, 1),
                "unit": "br/min",
            }
        )

    # Factor in recent workout load
    recent_completed = [s for s in recent_sessions if s.status == "completed"][:5]
    if recent_completed:
        avg_recent_mov = _mean(
            [s.avg_movement_intensity for s in recent_completed if s.avg_movement_intensity is not None]
        )
        if avg_recent_mov is not None:
            stress_points += min(35.0, avg_recent_mov * 0.4)
            factors += 0.5

    if factors == 0:
        fatigue_index = None
        label = "Insufficient Data"
    else:
        fatigue_index = round(max(0.0, min(100.0, stress_points / factors)), 1)
        if fatigue_index < 30:
            label = "Low Strain Trend"
        elif fatigue_index < 55:
            label = "Moderate Strain Trend"
        elif fatigue_index < 75:
            label = "Elevated Strain Trend"
        else:
            label = "High Strain Trend"

    observations: list[str] = []
    if fatigue_index is None:
        observations.append(
            "Connect an ESP32 sensor stream or calibrate your baseline from recorded sessions to view trends."
        )
    elif fatigue_index < 30:
        observations.append(
            "Observed metrics track close to your personal baseline range with no pronounced strain drift."
        )
    elif fatigue_index < 55:
        observations.append(
            "Moderate upward drift observed in one or more tracked signals relative to personal baseline."
        )
    else:
        observations.append(
            "Pronounced deviation from personal baseline observed across available sensors. Verify sensor placement and check recent training load."
        )

    if recent_completed:
        observations.append(
            f"Trend analysis includes context from your {len(recent_completed)} most recent completed session(s)."
        )

    return {
        "fatigue_index": fatigue_index,
        "label": label,
        "has_baseline": has_baseline,
        "deviations": deviations,
        "observations": observations,
        "warnings": warnings,
        "disclaimer": (
            "Experimental trend indicator comparing prototype sensor readings with personal baseline. "
            "It does not diagnose fatigue or constitute medical advice."
        ),
    }


def calculate_recovery_trend(
    athlete: Optional[Athlete],
    completed_sessions: list[WorkoutSession],
) -> dict[str, Any]:
    """Recovery monitoring analysis across sessions using resting HR and HRV trends."""
    sessions_chrono = sorted(completed_sessions, key=lambda s: s.started_at)
    history: list[dict[str, Any]] = []
    for s in sessions_chrono:
        history.append(
            {
                "session_id": s.id,
                "title": s.title,
                "date": s.started_at.isoformat(),
                "source_mode": s.source_mode,
                "resting_hr": s.resting_heart_rate_est or s.min_heart_rate,
                "avg_hr": s.avg_heart_rate,
                "hrv_rmssd": s.avg_hrv_rmssd,
                "movement_intensity": s.avg_movement_intensity,
                "performance_score": s.performance_score,
                "fatigue_index": s.fatigue_index,
                "recovery_index": s.recovery_index,
            }
        )

    rhr_vals = [h["resting_hr"] for h in history if h["resting_hr"] is not None]
    hrv_vals = [h["hrv_rmssd"] for h in history if h["hrv_rmssd"] is not None]

    ref_rhr = athlete.baseline_resting_hr if athlete and athlete.baseline_resting_hr else _mean(rhr_vals)
    ref_hrv = athlete.baseline_hrv_rmssd if athlete and athlete.baseline_hrv_rmssd else _mean(hrv_vals)

    latest_rhr = rhr_vals[-1] if rhr_vals else None
    latest_hrv = hrv_vals[-1] if hrv_vals else None
    prev_hrv = hrv_vals[-2] if len(hrv_vals) >= 2 else None
    prev_rhr = rhr_vals[-2] if len(rhr_vals) >= 2 else None

    score_parts: list[float] = []
    if latest_rhr is not None and ref_rhr is not None and ref_rhr > 0:
        rhr_delta = latest_rhr - ref_rhr
        score_parts.append(max(0.0, min(100.0, 82.0 - rhr_delta * 3.5)))
    if latest_hrv is not None and ref_hrv is not None and ref_hrv > 0:
        hrv_ratio = latest_hrv / ref_hrv
        score_parts.append(max(0.0, min(100.0, hrv_ratio * 78.0)))

    recovery_index = round(sum(score_parts) / len(score_parts), 1) if score_parts else None
    if recovery_index is None:
        trend_status = "Awaiting Session Data"
    elif recovery_index >= 78:
        trend_status = "Favorable Baseline Alignment"
    elif recovery_index >= 58:
        trend_status = "Stable / Moderate Trend"
    else:
        trend_status = "Below Baseline Trend"

    observations: list[str] = []
    if latest_hrv is not None and prev_hrv is not None:
        diff = latest_hrv - prev_hrv
        direction = "higher" if diff >= 0 else "lower"
        observations.append(
            f"Latest session HRV (RMSSD) is {abs(diff):.1f} ms {direction} than the previous recorded session."
        )
    if latest_rhr is not None and prev_rhr is not None:
        diff = latest_rhr - prev_rhr
        direction = "lower" if diff <= 0 else "higher"
        observations.append(
            f"Latest estimated resting HR is {abs(diff):.1f} BPM {direction} compared to the previous session."
        )
    if not observations:
        observations.append(
            "Complete at least two sessions with valid heart rate / ECG data to enable session-to-session trend comparisons."
        )

    return {
        "recovery_index": recovery_index,
        "trend_status": trend_status,
        "baseline_resting_hr": round(ref_rhr, 1) if ref_rhr is not None else None,
        "baseline_hrv_rmssd": round(ref_hrv, 1) if ref_hrv is not None else None,
        "latest_resting_hr": round(latest_rhr, 1) if latest_rhr is not None else None,
        "latest_hrv_rmssd": round(latest_hrv, 1) if latest_hrv is not None else None,
        "history": history,
        "observations": observations,
        "disclaimer": (
            "Informational trend comparison derived from prototype sensors. "
            "Not a medical recovery recommendation or clinical assessment."
        ),
    }


def summarize_session_samples(
    samples: list[TelemetrySample],
    session: WorkoutSession,
    athlete: Optional[Athlete],
    weights: Optional[PerformanceWeightConfig],
) -> None:
    """Populate WorkoutSession aggregate statistics from valid TelemetrySample rows."""
    hrs = [s.heart_rate for s in samples if s.heart_rate is not None]
    spo2s = [s.spo2 for s in samples if s.spo2 is not None]
    brs = [s.breathing_rate for s in samples if s.breathing_rate is not None]
    hrvs = [s.hrv_rmssd for s in samples if s.hrv_rmssd is not None]
    movs = [s.movement_intensity for s in samples if s.movement_intensity is not None]
    temps = [s.temperature for s in samples if s.temperature is not None]
    pressures = [s.pressure for s in samples if s.pressure is not None]

    session.sample_count = len(samples)
    session.avg_heart_rate = _mean(hrs)
    session.max_heart_rate = round(max(hrs), 1) if hrs else None
    session.min_heart_rate = round(min(hrs), 1) if hrs else None
    if hrs:
        sorted_hrs = sorted(hrs)
        k = max(1, len(sorted_hrs) // 10)
        session.resting_heart_rate_est = _mean(sorted_hrs[:k])
    session.avg_spo2 = _mean(spo2s)
    session.min_spo2 = round(min(spo2s), 1) if spo2s else None
    session.avg_breathing_rate = _mean(brs)
    session.avg_hrv_rmssd = _mean(hrvs)
    session.avg_movement_intensity = _mean(movs)
    session.max_movement_intensity = round(max(movs), 1) if movs else None
    session.avg_temperature = _mean(temps)
    session.avg_pressure = _mean(pressures)

    qualities = [s.signal_quality.lower() for s in samples if s.signal_quality]
    if not qualities:
        session.data_quality_summary = "insufficient" if len(samples) == 0 else "unknown"
        session.good_quality_ratio = None
    else:
        good_count = sum(1 for q in qualities if q in {"good", "excellent", "fair"})
        ratio = good_count / len(qualities)
        session.good_quality_ratio = round(ratio * 100.0, 1)
        if ratio >= 0.8:
            session.data_quality_summary = "good"
        elif ratio >= 0.5:
            session.data_quality_summary = "moderate"
        else:
            session.data_quality_summary = "poor"

    perf = calculate_performance_score(
        avg_hr=session.avg_heart_rate,
        avg_movement=session.avg_movement_intensity,
        avg_breathing=session.avg_breathing_rate,
        avg_hrv=session.avg_hrv_rmssd,
        duration_seconds=session.duration_seconds,
        baseline_rhr=athlete.baseline_resting_hr if athlete else None,
        baseline_hrv=athlete.baseline_hrv_rmssd if athlete else None,
        baseline_br=athlete.baseline_breathing_rate if athlete else None,
        weights=weights,
    )
    session.performance_score = perf["overall_score"]
    session.performance_breakdown = perf

    fatigue = calculate_fatigue_trend(
        athlete=athlete,
        current_hr=session.avg_heart_rate,
        current_hrv=session.avg_hrv_rmssd,
        current_br=session.avg_breathing_rate,
        current_movement=session.avg_movement_intensity,
        recent_sessions=[],
        signal_quality=session.data_quality_summary,
    )
    session.fatigue_index = fatigue["fatigue_index"]
    session.fatigue_label = fatigue["label"]

    # Estimate recovery index snapshot
    parts = []
    if session.resting_heart_rate_est and athlete and athlete.baseline_resting_hr:
        parts.append(max(0.0, min(100.0, 82.0 - (session.resting_heart_rate_est - athlete.baseline_resting_hr) * 3.5)))
    if session.avg_hrv_rmssd and athlete and athlete.baseline_hrv_rmssd:
        parts.append(max(0.0, min(100.0, (session.avg_hrv_rmssd / athlete.baseline_hrv_rmssd) * 78.0)))
    elif session.avg_hrv_rmssd:
        parts.append(max(0.0, min(100.0, (session.avg_hrv_rmssd / 50.0) * 75.0)))
    session.recovery_index = round(sum(parts) / len(parts), 1) if parts else None
