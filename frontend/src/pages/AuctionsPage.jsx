import { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BadgeCheck, Clock, Gavel, QrCode, RefreshCw, ShieldCheck, Thermometer, Warehouse } from "lucide-react";
import { getTransparentAuctions } from "../api/auctionApi.js";
import { useAuth } from "../context/AuthContext.jsx";
import "../styles/logs.css";

function qrUrl(payload) {
    return `https://api.qrserver.com/v1/create-qr-code/?size=132x132&margin=8&data=${encodeURIComponent(payload)}`;
}

function formatDateTime(value) {
    if (!value) return "N/A";
    return new Date(value).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function riskColor(value) {
    if (value >= 70) return "var(--error)";
    if (value >= 45) return "#fbbf24";
    return "var(--success)";
}

export default function AuctionsPage() {
    const { token } = useAuth();
    const [state, setState] = useState({ loading: true, error: "", auctions: [] });

    const loadAuctions = useCallback(async () => {
        try {
            const data = await getTransparentAuctions(token);
            setState({ loading: false, error: "", auctions: data.auctions || [] });
        } catch (error) {
            setState({ loading: false, error: error.message || "Failed to load transparent auctions.", auctions: [] });
        }
    }, [token]);

    useEffect(() => {
        setState((current) => ({ ...current, loading: true }));
        loadAuctions();
        const timer = window.setInterval(loadAuctions, 15000);
        return () => window.clearInterval(timer);
    }, [loadAuctions]);

    const summary = useMemo(() => {
        const value = state.auctions.reduce((total, auction) => total + auction.current_highest_bid * auction.catch_weight_kg, 0);
        const avgRisk = state.auctions.length
            ? state.auctions.reduce((total, auction) => total + auction.spoilage_percentage, 0) / state.auctions.length
            : 0;
        return { value, avgRisk };
    }, [state.auctions]);

    return (
        <div className="logs-page" style={{ padding: 0 }}>
            <div style={{ maxWidth: "1180px", margin: "0 auto" }}>
                <motion.div
                    initial={{ opacity: 0, y: -18 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ marginBottom: "1.5rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                        <div style={{ background: "var(--accent)", padding: "12px", borderRadius: "12px", color: "var(--bg-dark)" }}>
                            <Gavel size={28} />
                        </div>
                        <div>
                            <h2 style={{ fontSize: "1.8rem", fontWeight: 800, color: "var(--text-on-dark)", marginBottom: "0.2rem" }}>
                                Transparent Auction Board
                            </h2>
                            <p style={{ color: "var(--muted)", margin: 0 }}>
                                Simulated auctions from recorded batches, cold storage evidence, and ML spoilage risk
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={loadAuctions}
                        style={{ display: "inline-flex", alignItems: "center", gap: "8px", border: "1px solid var(--accent)", background: "rgba(0,194,209,0.12)", color: "var(--accent)", padding: "10px 14px", borderRadius: "8px", fontWeight: 700, cursor: "pointer" }}
                    >
                        <RefreshCw size={16} /> Refresh
                    </button>
                </motion.div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px", marginBottom: "1.5rem" }}>
                    <Summary label="Live Auctions" value={state.auctions.length} />
                    <Summary label="Simulated Value" value={`Rs ${Math.round(summary.value).toLocaleString("en-IN")}`} />
                    <Summary label="Average Spoilage" value={`${summary.avgRisk.toFixed(1)}%`} color={riskColor(summary.avgRisk)} />
                    <Summary label="Warehouse Bidding" value="Disabled" color="var(--success)" />
                </div>

                {state.loading && <p style={{ color: "var(--accent)" }}>Building transparent auction cards...</p>}
                {state.error && <p style={{ color: "var(--error)" }}>{state.error}</p>}
                {!state.loading && !state.error && state.auctions.length === 0 && (
                    <div className="glass-panel" style={{ borderRadius: "14px", padding: "1.25rem", color: "var(--muted)" }}>
                        No eligible stored batches yet. Record batches and mark them as stored/landed/fresh to simulate auctions.
                    </div>
                )}

                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: "18px" }}>
                    {state.auctions.map((auction, index) => (
                        <TransparentAuctionCard key={auction.auction_id} auction={auction} index={index} />
                    ))}
                </div>
            </div>
        </div>
    );
}

export function TransparentAuctionCard({ auction, index = 0, fisherman = false }) {
    return (
        <motion.article
            className="glass-panel"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04 }}
            style={{ borderRadius: "14px", padding: "1.15rem", border: "1px solid var(--glass-border)" }}
        >
            <div style={{ display: "flex", justifyContent: "space-between", gap: "14px", alignItems: "flex-start" }}>
                <div>
                    <p style={{ color: "var(--muted)", margin: "0 0 5px", fontSize: "0.75rem", fontWeight: 800 }}>{auction.auction_id}</p>
                    <h3 style={{ color: "var(--text-on-dark)", margin: 0, fontSize: "1.22rem" }}>{auction.species_name}</h3>
                    <p style={{ color: "var(--muted)", margin: "4px 0 0", fontSize: "0.86rem" }}>Batch {auction.batch_id} | {auction.catch_weight_kg} kg | Grade {auction.quality_grade || "N/A"}</p>
                </div>
                <div style={{ textAlign: "center" }}>
                    <img src={qrUrl(auction.qr_payload)} alt={`QR for ${auction.auction_id}`} style={{ width: 86, height: 86, borderRadius: 8, background: "#fff" }} />
                    <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: "0.7rem", display: "flex", alignItems: "center", gap: 4, justifyContent: "center" }}>
                        <QrCode size={12} /> QR
                    </p>
                </div>
            </div>

            {fisherman && (
                <div style={{ marginTop: 12, padding: 10, borderRadius: 10, background: "rgba(52,211,153,0.12)", color: "var(--success)", fontWeight: 800, fontSize: "0.82rem" }}>
                    Warehouse: {auction.warehouse.room_id} | {auction.warehouse.location}
                </div>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "10px", marginTop: "16px" }}>
                <Metric icon={<Gavel size={15} />} label="Highest quote" value={`Rs ${auction.current_highest_bid}/kg`} color="var(--success)" />
                <Metric icon={<ShieldCheck size={15} />} label="Spoilage" value={`${auction.spoilage_percentage}%`} color={riskColor(auction.spoilage_percentage)} />
                <Metric icon={<Clock size={15} />} label="Stored time" value={`${auction.stored_hours}h`} />
                <Metric icon={<Thermometer size={15} />} label="Cold room" value={`${auction.warehouse.current_temp ?? "N/A"}C`} />
            </div>

            <div style={{ marginTop: "14px", border: "1px solid var(--glass-border)", borderRadius: "10px", padding: "12px", background: "rgba(0,0,0,0.18)" }}>
                <p style={{ margin: "0 0 7px", color: "var(--muted)", fontSize: "0.75rem", fontWeight: 800, display: "flex", alignItems: "center", gap: "6px" }}>
                    <Warehouse size={14} /> Warehouse Evidence
                </p>
                <p style={{ color: "var(--text-on-dark)", margin: 0, fontSize: "0.9rem" }}>
                    {auction.warehouse.room_id} at {auction.warehouse.location}
                </p>
                <p style={{ color: "var(--muted)", margin: "4px 0 0", fontSize: "0.78rem" }}>
                    Recent logs: {auction.temperature_logs.length ? auction.temperature_logs.map((log) => `${Number(log.recorded_temp).toFixed(1)}C`).join(" | ") : "No logs yet"}
                </p>
            </div>

            <div style={{ marginTop: "14px" }}>
                <p style={{ margin: "0 0 8px", color: "var(--muted)", fontSize: "0.75rem", fontWeight: 800 }}>Simulated buyer quotes</p>
                <div style={{ display: "grid", gap: "8px" }}>
                    {auction.simulated_bids.map((bid) => (
                        <div key={bid.buyer_name} style={{ display: "flex", justifyContent: "space-between", gap: "10px", padding: "9px 10px", borderRadius: "9px", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)", fontSize: "0.84rem" }}>
                            <span><BadgeCheck size={13} style={{ verticalAlign: "middle", color: "var(--accent)", marginRight: 5 }} />{bid.buyer_name}</span>
                            <strong>Rs {bid.bid_price_per_kg}/kg</strong>
                        </div>
                    ))}
                </div>
            </div>

            <p style={{ color: "var(--muted)", fontSize: "0.75rem", margin: "13px 0 0" }}>
                Caught: {formatDateTime(auction.catch_time)} | Shelf left: {auction.shelf_life_remaining_hours}h | {auction.recommended_action}
            </p>
        </motion.article>
    );
}

function Metric({ icon, label, value, color = "var(--text-on-dark)" }) {
    return (
        <div style={{ border: "1px solid var(--glass-border)", borderRadius: "10px", padding: "10px", background: "rgba(0,0,0,0.16)" }}>
            <p style={{ color: "var(--muted)", margin: "0 0 6px", fontSize: "0.72rem", display: "flex", alignItems: "center", gap: "5px" }}>{icon} {label}</p>
            <strong style={{ color }}>{value}</strong>
        </div>
    );
}

function Summary({ label, value, color = "var(--text-on-dark)" }) {
    return (
        <div className="glass-panel" style={{ borderRadius: "14px", padding: "1rem", border: "1px solid var(--glass-border)" }}>
            <p style={{ color: "var(--muted)", margin: "0 0 8px", fontSize: "0.78rem", fontWeight: 800 }}>{label}</p>
            <strong style={{ color, fontSize: "1.45rem" }}>{value}</strong>
        </div>
    );
}
