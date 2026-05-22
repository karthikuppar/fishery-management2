import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Activity, AlertTriangle, BarChart3, BrainCircuit, Clock, RefreshCw, ShieldCheck, Thermometer } from "lucide-react";
import { getBatchShelfLife } from "../api/analyticsApi.js";
import { useAuth } from "../context/AuthContext.jsx";
import "../styles/logs.css";

const cardStyle = {
    borderRadius: "14px",
    padding: "1.25rem",
    border: "1px solid var(--glass-border)",
};

function riskTone(risk) {
    if (risk >= 0.7) return { color: "var(--error)", bg: "rgba(255,107,107,0.12)", label: "High risk" };
    if (risk >= 0.45) return { color: "#fbbf24", bg: "rgba(251,191,36,0.12)", label: "Watch" };
    return { color: "var(--success)", bg: "rgba(52,211,153,0.12)", label: "Healthy" };
}

function formatHours(hours) {
    if (hours === undefined || hours === null) return "0h";
    const value = Number(hours);
    if (value >= 24) return `${Math.floor(value / 24)}d ${Math.round(value % 24)}h`;
    return `${Math.round(value)}h`;
}

function formatDate(value) {
    if (!value) return "N/A";
    return new Date(value).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });
}

export default function AnalyticsPage() {
    const { token } = useAuth();
    const [state, setState] = useState({ loading: true, error: "", data: null });

    const loadPredictions = useCallback(async () => {
        setState({ loading: true, error: "", data: null });
        try {
            const data = await getBatchShelfLife(token);
            setState({ loading: false, error: "", data });
        } catch (error) {
            setState({ loading: false, error: error.message || "Failed to load analytics.", data: null });
        }
    }, [token]);

    useEffect(() => {
        loadPredictions();
        const timer = window.setInterval(loadPredictions, 30000);
        return () => window.clearInterval(timer);
    }, [loadPredictions]);

    const batches = state.data?.batches || [];
    const highestId = state.data?.highest_shelf_life_batch_id;
    const summary = useMemo(() => {
        const highRisk = batches.filter((batch) => batch.predicted_risk >= 0.7).length;
        const avgShelf = batches.length
            ? batches.reduce((total, batch) => total + batch.shelf_life_remaining_hours, 0) / batches.length
            : 0;
        return { highRisk, avgShelf };
    }, [batches]);

    return (
        <div className="logs-page" style={{ padding: 0 }}>
            <div style={{ maxWidth: "1180px", margin: "0 auto" }}>
                <motion.div
                    initial={{ opacity: 0, y: -18 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ marginBottom: "1.5rem", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <div style={{ background: "var(--accent)", padding: "12px", borderRadius: "12px", color: "var(--bg-dark)" }}>
                            <BarChart3 size={28} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text-on-dark)", marginBottom: "0.2rem" }}>
                                Batch Shelf-Life Intelligence
                            </h2>
                            <p style={{ color: "var(--muted)", margin: 0 }}>
                                Continuous ML spoilage prediction for every recorded catch batch
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={loadPredictions}
                        style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "8px",
                            border: "1px solid var(--accent)",
                            background: "rgba(0,194,209,0.12)",
                            color: "var(--accent)",
                            padding: "10px 14px",
                            borderRadius: "8px",
                            fontWeight: 700,
                            cursor: "pointer",
                        }}
                    >
                        <RefreshCw size={16} /> Refresh
                    </button>
                </motion.div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px", marginBottom: "1.5rem" }}>
                    <div className="glass-panel" style={cardStyle}>
                        <p style={{ color: "var(--muted)", margin: 0, fontSize: "0.8rem", fontWeight: 700 }}>Recorded Batches</p>
                        <strong style={{ color: "var(--text-on-dark)", fontSize: "2rem" }}>{batches.length}</strong>
                    </div>
                    <div className="glass-panel" style={cardStyle}>
                        <p style={{ color: "var(--muted)", margin: 0, fontSize: "0.8rem", fontWeight: 700 }}>Average Shelf Life Left</p>
                        <strong style={{ color: "var(--accent)", fontSize: "2rem" }}>{formatHours(summary.avgShelf)}</strong>
                    </div>
                    <div className="glass-panel" style={cardStyle}>
                        <p style={{ color: "var(--muted)", margin: 0, fontSize: "0.8rem", fontWeight: 700 }}>High Risk</p>
                        <strong style={{ color: summary.highRisk ? "var(--error)" : "var(--success)", fontSize: "2rem" }}>{summary.highRisk}</strong>
                    </div>
                    <div className="glass-panel" style={cardStyle}>
                        <p style={{ color: "var(--muted)", margin: 0, fontSize: "0.8rem", fontWeight: 700 }}>Model Status</p>
                        <strong style={{ color: state.data?.ml_ready ? "var(--success)" : "#fbbf24", fontSize: "1.1rem" }}>
                            {state.data?.ml_ready ? "ML model active" : "Heuristic fallback"}
                        </strong>
                    </div>
                </div>

                {state.loading && <p style={{ color: "var(--accent)" }}>Running predictions for recorded batches...</p>}
                {state.error && <p style={{ color: "var(--error)" }}>{state.error}</p>}

                {!state.loading && !state.error && batches.length === 0 && (
                    <div className="glass-panel" style={{ ...cardStyle, color: "var(--muted)" }}>
                        No catch batches recorded yet. Add catches from the Catch page and they will appear here automatically.
                    </div>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(285px, 1fr))", gap: "18px" }}>
                    {batches.map((batch, index) => {
                        const tone = riskTone(batch.predicted_risk);
                        const isBest = batch.batch_id === highestId;
                        return (
                            <motion.article
                                key={batch.batch_id}
                                className="glass-panel"
                                initial={{ opacity: 0, y: 16 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: index * 0.04 }}
                                style={{
                                    ...cardStyle,
                                    background: isBest ? "rgba(52,211,153,0.12)" : "rgba(255,255,255,0.04)",
                                    border: isBest ? "1px solid rgba(52,211,153,0.55)" : "1px solid var(--glass-border)",
                                }}
                            >
                                <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "flex-start" }}>
                                    <div>
                                        <p style={{ color: "var(--muted)", fontSize: "0.75rem", fontWeight: 800, margin: "0 0 4px" }}>
                                            BATCH #{batch.batch_id}
                                        </p>
                                        <h3 style={{ color: "var(--text-on-dark)", margin: 0, fontSize: "1.15rem" }}>{batch.species_name}</h3>
                                        <p style={{ color: "var(--muted)", margin: "4px 0 0", fontSize: "0.85rem" }}>{batch.landing_port}</p>
                                    </div>
                                    <span style={{ background: tone.bg, color: tone.color, borderRadius: "999px", padding: "6px 9px", fontSize: "0.72rem", fontWeight: 800 }}>
                                        {isBest ? "BEST SHELF" : tone.label}
                                    </span>
                                </div>

                                <div style={{ marginTop: "18px" }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "7px", color: "var(--muted)", fontSize: "0.8rem" }}>
                                        <span>Shelf life left</span>
                                        <strong style={{ color: isBest ? "var(--success)" : "var(--text-on-dark)" }}>{formatHours(batch.shelf_life_remaining_hours)}</strong>
                                    </div>
                                    <div style={{ height: "9px", borderRadius: "999px", background: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
                                        <div
                                            style={{
                                                width: `${Math.max(4, 100 - batch.shelf_life_used_percent)}%`,
                                                height: "100%",
                                                background: isBest ? "var(--success)" : tone.color,
                                                borderRadius: "999px",
                                            }}
                                        />
                                    </div>
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginTop: "16px" }}>
                                    <Metric icon={<AlertTriangle size={15} />} label="Risk" value={`${Math.round(batch.predicted_risk * 100)}%`} color={tone.color} />
                                    <Metric icon={<ShieldCheck size={15} />} label="Confidence" value={`${Math.round(batch.confidence_score * 100)}%`} />
                                    <Metric icon={<Clock size={15} />} label="Age" value={formatHours(batch.hours_since_catch)} />
                                    <Metric icon={<Thermometer size={15} />} label="Temp" value={`${batch.storage_temp.toFixed(1)}C`} />
                                </div>

                                <div style={{ marginTop: "16px", padding: "12px", borderRadius: "10px", background: "rgba(0,0,0,0.24)", color: "var(--text-on-dark)", fontSize: "0.85rem" }}>
                                    <BrainCircuit size={15} style={{ marginRight: "6px", verticalAlign: "middle", color: "var(--accent)" }} />
                                    {batch.recommended_action}
                                </div>
                                <p style={{ color: "var(--muted)", fontSize: "0.75rem", margin: "12px 0 0" }}>
                                    Caught: {formatDate(batch.catch_time)} | Weight: {batch.catch_weight_kg} kg | Status: {batch.current_status}
                                </p>
                            </motion.article>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

function Metric({ icon, label, value, color = "var(--text-on-dark)" }) {
    return (
        <div style={{ border: "1px solid var(--glass-border)", borderRadius: "10px", padding: "10px", background: "rgba(0,0,0,0.16)" }}>
            <p style={{ color: "var(--muted)", margin: "0 0 6px", fontSize: "0.72rem", display: "flex", alignItems: "center", gap: "5px" }}>
                {icon} {label}
            </p>
            <strong style={{ color }}>{value}</strong>
        </div>
    );
}
