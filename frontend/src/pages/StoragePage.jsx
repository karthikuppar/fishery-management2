import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Activity, Box, Clock, RefreshCw, Snowflake, ThermometerSun, Warehouse } from "lucide-react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getLiveStorageRooms } from "../api/storageApi.js";
import { useAuth } from "../context/AuthContext.jsx";
import "../styles/logs.css";

function tempColor(temp) {
    if (temp >= 0 && temp <= 4) return "var(--success)";
    if (temp < 0) return "#60a5fa";
    return "var(--error)";
}

function formatLogTime(value) {
    if (!value) return "";
    return new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function chartData(logs = []) {
    return [...logs].reverse().map((log) => ({
        time: formatLogTime(log.timestamp),
        temp: Number(log.recorded_temp),
    }));
}

export default function StoragePage() {
    const { token } = useAuth();
    const [state, setState] = useState({ loading: true, error: "", rooms: [] });

    const loadRooms = useCallback(async () => {
        try {
            const data = await getLiveStorageRooms(token);
            setState({ loading: false, error: "", rooms: data.rooms || [] });
        } catch (error) {
            setState({ loading: false, error: error.message || "Failed to load cold rooms.", rooms: [] });
        }
    }, [token]);

    useEffect(() => {
        setState((current) => ({ ...current, loading: true }));
        loadRooms();
        const timer = window.setInterval(loadRooms, 10000);
        return () => window.clearInterval(timer);
    }, [loadRooms]);

    const summary = useMemo(() => {
        const batches = state.rooms.reduce((total, room) => total + room.stored_batches.length, 0);
        const avgTemp = state.rooms.length
            ? state.rooms.reduce((total, room) => total + Number(room.current_temp || 0), 0) / state.rooms.length
            : 0;
        return { batches, avgTemp };
    }, [state.rooms]);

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
                            <Warehouse size={28} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text-on-dark)", marginBottom: "0.2rem" }}>
                                Cold Storage Rooms
                            </h2>
                            <p style={{ color: "var(--muted)", margin: 0 }}>
                                Room cards with stored batches and automated 0-4C temperature fluctuation
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={loadRooms}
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
                    <SummaryCard label="Cold Rooms" value={state.rooms.length} icon={<Snowflake size={18} />} />
                    <SummaryCard label="Stored Batches" value={summary.batches} icon={<Box size={18} />} />
                    <SummaryCard label="Average Temp" value={`${summary.avgTemp.toFixed(1)}C`} icon={<ThermometerSun size={18} />} color={tempColor(summary.avgTemp)} />
                    <SummaryCard label="Automation" value="20s loop" icon={<Activity size={18} />} color="var(--success)" />
                </div>

                {state.loading && <p style={{ color: "var(--accent)" }}>Loading room telemetry...</p>}
                {state.error && <p style={{ color: "var(--error)" }}>{state.error}</p>}

                {!state.loading && !state.error && state.rooms.length === 0 && (
                    <div className="glass-panel" style={{ borderRadius: "14px", padding: "1.25rem", color: "var(--muted)" }}>
                        No cold storage units recorded yet.
                    </div>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "18px" }}>
                    {state.rooms.map((room, index) => (
                        <motion.article
                            key={room.id}
                            className="glass-panel"
                            initial={{ opacity: 0, y: 16 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                            style={{ borderRadius: "14px", padding: "1.25rem", border: "1px solid var(--glass-border)" }}
                        >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "12px" }}>
                                <div>
                                    <p style={{ margin: "0 0 5px", color: "var(--muted)", fontSize: "0.75rem", fontWeight: 800 }}>ROOM ID</p>
                                    <h3 style={{ margin: 0, color: "var(--text-on-dark)", fontSize: "1.35rem" }}>{room.room_id}</h3>
                                    <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: "0.86rem" }}>{room.location}</p>
                                </div>
                                <span style={{ color: tempColor(room.current_temp), background: "rgba(0,0,0,0.25)", borderRadius: "10px", padding: "8px 10px", fontWeight: 900 }}>
                                    {Number(room.current_temp).toFixed(1)}C
                                </span>
                            </div>

                            <div style={{ marginTop: "18px" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", color: "var(--muted)", fontSize: "0.8rem", marginBottom: "7px" }}>
                                    <span>Capacity</span>
                                    <strong style={{ color: "var(--text-on-dark)" }}>{room.current_load_kg} / {room.max_capacity_kg} kg</strong>
                                </div>
                                <div style={{ height: "9px", borderRadius: "999px", background: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
                                    <div style={{ width: `${Math.min(100, room.capacity_percent)}%`, height: "100%", background: "var(--accent)", borderRadius: "999px" }} />
                                </div>
                            </div>

                            <div style={{ height: "150px", marginTop: "18px", border: "1px solid var(--glass-border)", borderRadius: "12px", padding: "8px", background: "rgba(0,0,0,0.18)" }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={chartData(room.temperature_logs)}>
                                        <XAxis dataKey="time" hide />
                                        <YAxis domain={[0, 4]} width={28} stroke="#94a3b8" />
                                        <Tooltip contentStyle={{ background: "#0b1e2d", border: "1px solid rgba(255,255,255,0.18)", color: "#fff" }} />
                                        <Line type="monotone" dataKey="temp" stroke="#34d399" strokeWidth={3} dot={false} />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>

                            <div style={{ marginTop: "18px" }}>
                                <h4 style={{ margin: "0 0 10px", color: "var(--text-on-dark)", display: "flex", alignItems: "center", gap: "8px" }}>
                                    <Box size={16} /> Stored Batches
                                </h4>
                                {room.stored_batches.length === 0 ? (
                                    <p style={{ color: "var(--muted)", margin: 0, fontSize: "0.88rem" }}>No batch assigned to this room.</p>
                                ) : (
                                    <div style={{ display: "grid", gap: "10px" }}>
                                        {room.stored_batches.map((batch) => (
                                            <div key={batch.batch_id} style={{ border: "1px solid var(--glass-border)", borderRadius: "10px", padding: "10px", background: "rgba(0,0,0,0.2)" }}>
                                                <div style={{ display: "flex", justifyContent: "space-between", gap: "10px" }}>
                                                    <strong style={{ color: "var(--accent)" }}>Batch {batch.batch_id}</strong>
                                                    <span style={{ color: "var(--muted)", fontSize: "0.8rem" }}>{batch.catch_weight_kg} kg</span>
                                                </div>
                                                <p style={{ color: "var(--text-on-dark)", margin: "6px 0 0", fontSize: "0.9rem" }}>{batch.species_name}</p>
                                                <p style={{ color: "var(--muted)", margin: "4px 0 0", fontSize: "0.78rem" }}>
                                                    {batch.landing_port} | Grade {batch.quality_grade || "N/A"} | {batch.current_status}
                                                </p>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <p style={{ color: "var(--muted)", fontSize: "0.75rem", margin: "14px 0 0", display: "flex", alignItems: "center", gap: "6px" }}>
                                <Clock size={13} /> Auto-refreshes every 10s; backend logs temperature every 20s.
                            </p>
                        </motion.article>
                    ))}
                </div>
            </div>
        </div>
    );
}

function SummaryCard({ label, value, icon, color = "var(--text-on-dark)" }) {
    return (
        <div className="glass-panel" style={{ borderRadius: "14px", padding: "1.1rem", border: "1px solid var(--glass-border)" }}>
            <p style={{ color: "var(--muted)", margin: "0 0 8px", fontSize: "0.78rem", fontWeight: 800, display: "flex", alignItems: "center", gap: "7px" }}>
                {icon} {label}
            </p>
            <strong style={{ color, fontSize: "1.8rem" }}>{value}</strong>
        </div>
    );
}
