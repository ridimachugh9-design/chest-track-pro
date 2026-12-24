import csv
import io
from typing import Optional
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from app.models import Athlete, TelemetrySample, WorkoutSession


def _fmt(val: Optional[float], unit: str = "", digits: int = 1) -> str:
    if val is None:
        return "N/A"
    return f"{val:.{digits}f}{(' ' + unit) if unit else ''}"


def _fmt_duration(seconds: float) -> str:
    total = int(max(0, seconds))
    h, rem = divmod(total, 3600)
    m, s = divmod(rem, 60)
    return f"{h:02d}:{m:02d}:{s:02d}"


def build_session_csv(
    session: WorkoutSession,
    athlete: Optional[Athlete],
    samples: list[TelemetrySample],
    include_raw: bool = False,
) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)

    writer.writerow(["CHEST-TRACK PRO - Workout Session Export"])
    writer.writerow(["Disclaimer", "Experimental prototype sensor data. Not clinically validated or for medical diagnosis."])
    writer.writerow(["Session ID", session.id])
    writer.writerow(["Title", session.title])
    writer.writerow(["Athlete", athlete.name if athlete else f"Athlete #{session.athlete_id}"])
    writer.writerow(["Mode", session.source_mode.upper()])
    writer.writerow(["Started At (UTC)", session.started_at.isoformat()])
    writer.writerow(["Duration", _fmt_duration(session.duration_seconds)])
    writer.writerow(["Avg Heart Rate (BPM)", session.avg_heart_rate])
    writer.writerow(["Max Heart Rate (BPM)", session.max_heart_rate])
    writer.writerow(["Min Heart Rate (BPM)", session.min_heart_rate])
    writer.writerow(["Avg SpO2 (%)", session.avg_spo2])
    writer.writerow(["Avg Breathing Rate (br/min)", session.avg_breathing_rate])
    writer.writerow(["Avg HRV RMSSD (ms)", session.avg_hrv_rmssd])
    writer.writerow(["Avg Movement Intensity", session.avg_movement_intensity])
    writer.writerow(["Performance Score (Experimental 0-100)", session.performance_score])
    writer.writerow(["Fatigue Trend", f"{session.fatigue_label or 'N/A'} ({session.fatigue_index if session.fatigue_index is not None else 'N/A'})"])
    writer.writerow(["Data Quality", session.data_quality_summary or "unknown"])
    writer.writerow([])

    headers = [
        "recorded_at", "transport", "device_id", "heart_rate", "spo2", "ecg",
        "hrv_rmssd", "breathing_rate", "temperature", "pressure",
        "accel_x", "accel_y", "accel_z", "gyro_x", "gyro_y", "gyro_z",
        "movement_intensity", "battery_percentage", "signal_quality",
    ]
    if include_raw:
        headers.append("raw_payload")
    writer.writerow(headers)

    for s in samples:
        row = [
            s.recorded_at.isoformat(), s.transport, s.device_id, s.heart_rate, s.spo2, s.ecg,
            s.hrv_rmssd, s.breathing_rate, s.temperature, s.pressure,
            s.accel_x, s.accel_y, s.accel_z, s.gyro_x, s.gyro_y, s.gyro_z,
            s.movement_intensity, s.battery_percentage, s.signal_quality,
        ]
        if include_raw:
            row.append(str(s.raw_payload) if s.raw_payload else "")
        writer.writerow(row)

    return buf.getvalue()


def build_session_pdf(
    session: WorkoutSession,
    athlete: Optional[Athlete],
    include_disclaimer: bool = True,
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4,
        rightMargin=1.8 * cm, leftMargin=1.8 * cm,
        topMargin=1.8 * cm, bottomMargin=1.8 * cm,
    )
    styles = getSampleStyleSheet()
    navy = colors.HexColor("#0B132B")
    cyan = colors.HexColor("#06B6D4")
    slate = colors.HexColor("#334155")
    light_bg = colors.HexColor("#F1F5F9")

    title_style = ParagraphStyle(
        "CTPTitle", parent=styles["Heading1"],
        textColor=navy, fontSize=20, spaceAfter=4,
    )
    sub_style = ParagraphStyle(
        "CTPSub", parent=styles["Normal"],
        textColor=cyan, fontSize=9, spaceAfter=14,
    )
    section_style = ParagraphStyle(
        "CTPSec", parent=styles["Heading2"],
        textColor=navy, fontSize=12, spaceBefore=12, spaceAfter=6,
    )
    note_style = ParagraphStyle(
        "CTPNote", parent=styles["Normal"],
        textColor=slate, fontSize=8.5, leading=12,
    )

    story = [
        Paragraph("CHEST-TRACK PRO", title_style),
        Paragraph("SMART ATHLETE PERFORMANCE & FATIGUE MONITORING SYSTEM — WORKOUT REPORT", sub_style),
    ]

    meta_data = [
        ["Athlete Name", athlete.name if athlete else f"Athlete #{session.athlete_id}", "Sport", (athlete.sport or "N/A") if athlete else "N/A"],
        ["Session Title", session.title, "Session Date (UTC)", session.started_at.strftime("%Y-%m-%d %H:%M")],
        ["Workout Duration", _fmt_duration(session.duration_seconds), "Data Source Mode", session.source_mode.upper()],
        ["Device ID", session.device_id or "N/A", "Recorded Samples", str(session.sample_count)],
    ]
    meta_table = Table(meta_data, colWidths=[3.5 * cm, 5.2 * cm, 3.8 * cm, 4.9 * cm])
    meta_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), light_bg),
        ("BACKGROUND", (2, 0), (2, -1), light_bg),
        ("TEXTCOLOR", (0, 0), (-1, -1), navy),
        ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
        ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(meta_table)

    story.append(Paragraph("Physiological & Movement Summary", section_style))
    metrics_data = [
        ["Metric", "Value", "Metric", "Value"],
        ["Average Heart Rate", _fmt(session.avg_heart_rate, "BPM"), "Average SpO2", _fmt(session.avg_spo2, "%")],
        ["Maximum Heart Rate", _fmt(session.max_heart_rate, "BPM"), "Avg Breathing Rate", _fmt(session.avg_breathing_rate, "br/min")],
        ["Minimum Heart Rate", _fmt(session.min_heart_rate, "BPM"), "HRV Summary (RMSSD)", _fmt(session.avg_hrv_rmssd, "ms")],
        ["Est. Resting HR", _fmt(session.resting_heart_rate_est, "BPM"), "Avg Movement Index", _fmt(session.avg_movement_intensity, "/100")],
        ["Avg Ambient Temp", _fmt(session.avg_temperature, "°C"), "Avg Atm. Pressure", _fmt(session.avg_pressure, "hPa")],
    ]
    m_table = Table(metrics_data, colWidths=[4.3 * cm, 4.4 * cm, 4.3 * cm, 4.4 * cm])
    m_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), navy),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, light_bg]),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(m_table)

    story.append(Paragraph("Experimental Analytics & Data Quality", section_style))
    analytics_data = [
        ["Indicator", "Result"],
        ["Performance Score (Experimental, 0–100)", _fmt(session.performance_score, "/ 100")],
        ["Fatigue Trend Indicator (Experimental)", f"{session.fatigue_label or 'Insufficient Data'} ({_fmt(session.fatigue_index, '')})"],
        ["Recovery Index Snapshot", _fmt(session.recovery_index, "/ 100")],
        ["Sensor Data Quality", f"{(session.data_quality_summary or 'unknown').upper()} ({_fmt(session.good_quality_ratio, '%')} good/fair packets)"],
    ]
    a_table = Table(analytics_data, colWidths=[7.5 * cm, 9.9 * cm])
    a_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0E7490")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTSIZE", (0, 0), (-1, -1), 9),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("PADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(a_table)

    if session.notes:
        story.append(Paragraph("Session Notes", section_style))
        story.append(Paragraph(session.notes, note_style))

    if include_disclaimer:
        story.append(Spacer(1, 0.8 * cm))
        disclaimer = (
            "<b>Experimental Prototype Notice:</b> CHEST-TRACK PRO is a prototype multi-sensor "
            "monitoring system intended for research, demonstration, and training experimentation. "
            "Performance scores, fatigue trend indicators, and sensor readings are NOT clinically "
            "validated, do not diagnose medical conditions, and must not be used for medical decisions "
            "or emergencies."
        )
        story.append(Paragraph(disclaimer, note_style))

    doc.build(story)
    return buf.getvalue()
