import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { getAllVessels, createVessel, deleteVessel } from "../api/vesselsApi.js";
import { motion } from "framer-motion";
import { MapPin, Navigation, Plus, Radar, RefreshCw, Ship } from "lucide-react";
import "../styles/logs.css";

const GEOAPIFY_KEY = import.meta.env.VITE_GEOAPIFY_API_KEY || "";

const portCoords = {
    Malpe: { lat: 13.3503, lng: 74.7047 },
    Udupi: { lat: 13.3409, lng: 74.7421 },
    Mangaluru: { lat: 12.9141, lng: 74.856 },
    Mangalore: { lat: 12.9141, lng: 74.856 },
    Karwar: { lat: 14.8185, lng: 74.1416 },
    Kundapur: { lat: 13.6316, lng: 74.6907 },
};

function getPortCoord(port = "") {
    const match = Object.keys(portCoords).find((name) => port.toLowerCase().includes(name.toLowerCase()));
    return portCoords[match] || { lat: 13.35, lng: 74.72 };
}

function vesselPosition(vessel, tick = 0) {
    const home = getPortCoord(vessel.home_port || "");
    const seed = Number(vessel.id || 1);
    const angle = tick / 18 + seed * 0.9;
    const radius = 0.035 + (seed % 4) * 0.012;
    return {
        lat: home.lat + Math.sin(angle) * radius,
        lng: home.lng + Math.cos(angle) * radius,
        speed: Math.round(6 + (seed % 5) * 2 + Math.abs(Math.sin(angle)) * 5),
        heading: Math.round(((angle * 57.3) + 360) % 360),
    };
}

function geoapifyMapUrl(tracked) {
    const center = tracked[0]?.position || { lat: 13.35, lng: 74.72 };
    const markers = tracked
        .slice(0, 12)
        .map((item) => `lonlat:${item.position.lng},${item.position.lat};color:%2300c2d1;size:medium;text:${item.vessel.id}`)
        .join("|");
    return `https://maps.geoapify.com/v1/staticmap?style=osm-bright&width=900&height=360&center=lonlat:${center.lng},${center.lat}&zoom=8&marker=${markers}&apiKey=${GEOAPIFY_KEY}`;
}

function formatDateTime(dateString) {
    if (!dateString) return "N/A";
    try {
        return new Date(dateString).toLocaleString("en-IN", {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    } catch {
        return "Invalid date";
    }
}

export default function VesselsPage() {
    const { token } = useAuth();
    const [vessels, setVessels] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [tick, setTick] = useState(0);
    const [form, setForm] = useState({
        registration_number: "",
        owner_name: "",
        owner_phone: "",
        vessel_type: "",
        capacity_kg: "",
        home_port: "",
    });

    useEffect(() => {
        loadVessels();
    }, []);

    useEffect(() => {
        const timer = window.setInterval(() => setTick((value) => value + 1), 4000);
        return () => window.clearInterval(timer);
    }, []);

    const trackedVessels = vessels.map((vessel) => ({
        vessel,
        position: vesselPosition(vessel, tick),
    }));

    async function loadVessels() {
        setLoading(true);
        setError("");
        try {
            const data = await getAllVessels(token);
            setVessels(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
            setError("Failed to load vessels.");
        } finally {
            setLoading(false);
        }
    }

    async function handleCreate(e) {
        e.preventDefault();
        try {
            await createVessel(
                {
                    ...form,
                    capacity_kg: parseInt(form.capacity_kg),
                },
                token
            );
            setShowForm(false);
            setForm({
                registration_number: "",
                owner_name: "",
                owner_phone: "",
                vessel_type: "",
                capacity_kg: "",
                home_port: "",
            });
            loadVessels();
        } catch (err) {
            console.error(err);
            alert("Failed to create vessel");
        }
    }

    async function handleDelete(id) {
        if (!confirm("Delete this vessel?")) return;
        try {
            await deleteVessel(id, token);
            loadVessels();
        } catch (err) {
            console.error(err);
            alert("Failed to delete vessel");
        }
    }

    return (
        <div className="logs-page" style={{ padding: "0" }}>
            <div style={{ maxWidth: '1000px', margin: '0 auto' }}>

                {/* Header */}
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ marginBottom: "2rem", display: 'flex', alignItems: 'center', gap: '12px' }}
                >
                    <div style={{ background: 'var(--accent)', padding: '12px', borderRadius: '12px', color: 'var(--bg-dark)' }}>
                        <Ship size={28} />
                    </div>
                    <div>
                        <h2 style={{ fontSize: "1.8rem", fontWeight: 700, color: "var(--text-on-dark)", marginBottom: "0.2rem" }}>
                            Vessels Management
                        </h2>
                        <p style={{ color: "var(--muted)", margin: 0 }}>
                            Register and manage your fishing fleet
                        </p>
                    </div>
                </motion.div>

                <motion.div
                    className="glass-panel"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{ borderRadius: "16px", padding: "1.25rem", marginBottom: "2rem" }}
                >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap" }}>
                        <div>
                            <h3 style={{ color: "var(--text-on-dark)", margin: "0 0 4px", display: "flex", alignItems: "center", gap: "8px" }}>
                                <Radar size={20} color="var(--accent)" /> Live Vessel Tracking
                            </h3>
                            <p style={{ color: "var(--muted)", margin: 0, fontSize: "0.9rem" }}>
                                Geoapify MSP-ready map with live simulated positions from registered vessels
                            </p>
                        </div>
                        <button
                            onClick={() => setTick((value) => value + 1)}
                            style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "rgba(0,194,209,0.12)", color: "var(--accent)", border: "1px solid var(--accent)", padding: "10px 12px", borderRadius: "8px", cursor: "pointer", fontWeight: 700 }}
                        >
                            <RefreshCw size={15} /> Ping
                        </button>
                    </div>

                    {GEOAPIFY_KEY && trackedVessels.length > 0 ? (
                        <img
                            src={geoapifyMapUrl(trackedVessels)}
                            alt="Geoapify live vessel map"
                            style={{ width: "100%", minHeight: "280px", objectFit: "cover", borderRadius: "12px", border: "1px solid var(--glass-border)" }}
                        />
                    ) : (
                        <div style={{ position: "relative", height: "310px", borderRadius: "12px", overflow: "hidden", border: "1px solid var(--glass-border)", background: "linear-gradient(135deg, rgba(0,194,209,0.16), rgba(15,23,42,0.9) 55%, rgba(52,211,153,0.12))" }}>
                            <div style={{ position: "absolute", inset: 0, backgroundImage: "linear-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.07) 1px, transparent 1px)", backgroundSize: "42px 42px" }} />
                            <div style={{ position: "absolute", left: "5%", right: "5%", top: "50%", height: "2px", background: "rgba(0,194,209,0.45)" }} />
                            <div style={{ position: "absolute", top: "1rem", left: "1rem", color: "var(--muted)", fontSize: "0.8rem", fontWeight: 700 }}>
                                Add VITE_GEOAPIFY_API_KEY for Geoapify map tiles
                            </div>
                            {trackedVessels.map(({ vessel, position }, index) => (
                                <div
                                    key={vessel.id}
                                    title={vessel.registration_number}
                                    style={{
                                        position: "absolute",
                                        left: `${12 + ((position.lng - 74.1) / 1.0) * 76}%`,
                                        top: `${12 + ((14.9 - position.lat) / 2.1) * 76}%`,
                                        transform: "translate(-50%, -50%)",
                                        transition: "all 850ms ease",
                                    }}
                                >
                                    <div style={{ width: 34, height: 34, borderRadius: "50%", background: "var(--accent)", color: "var(--bg-dark)", display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 0 30px rgba(0,194,209,0.45)", fontWeight: 900 }}>
                                        {index + 1}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: "12px", marginTop: "1rem" }}>
                        {trackedVessels.map(({ vessel, position }) => (
                            <div key={vessel.id} style={{ border: "1px solid var(--glass-border)", borderRadius: "10px", padding: "12px", background: "rgba(0,0,0,0.18)" }}>
                                <strong style={{ color: "var(--text-on-dark)" }}>{vessel.registration_number}</strong>
                                <p style={{ color: "var(--muted)", margin: "5px 0", fontSize: "0.82rem" }}>
                                    <MapPin size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />
                                    {position.lat.toFixed(4)}, {position.lng.toFixed(4)}
                                </p>
                                <p style={{ color: "var(--accent)", margin: 0, fontSize: "0.82rem", fontWeight: 700 }}>
                                    <Navigation size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />
                                    {position.speed} kn | heading {position.heading} deg
                                </p>
                            </div>
                        ))}
                    </div>
                </motion.div>

                {/* Create Vessel Form Card */}
                <motion.div
                    className="glass-panel"
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    style={{
                        borderRadius: "16px",
                        padding: "2rem",
                        marginBottom: "3rem"
                    }}
                >
                    <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--accent)", marginBottom: "1.5rem", display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Plus size={18} /> Register New Vessel
                    </h3>

                    <form onSubmit={handleCreate}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Registration Number <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    required
                                    value={form.registration_number}
                                    onChange={(e) => setForm({ ...form, registration_number: e.target.value })}
                                    placeholder="Enter registration number"
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Owner Name <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    required
                                    value={form.owner_name}
                                    onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Owner Phone
                                </label>
                                <input
                                    value={form.owner_phone}
                                    onChange={(e) => setForm({ ...form, owner_phone: e.target.value })}
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Vessel Type <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    required
                                    value={form.vessel_type}
                                    onChange={(e) => setForm({ ...form, vessel_type: e.target.value })}
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Capacity (kg) <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    type="number"
                                    required
                                    value={form.capacity_kg}
                                    onChange={(e) => setForm({ ...form, capacity_kg: e.target.value })}
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Home Port <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    required
                                    value={form.home_port}
                                    onChange={(e) => setForm({ ...form, home_port: e.target.value })}
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                        </div>

                        <div style={{ marginTop: "2rem" }}>
                            <motion.button
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.98 }}
                                type="submit"
                                className="glow-edge"
                                style={{
                                    width: "100%",
                                    background: "var(--accent)",
                                    color: "var(--bg-dark)",
                                    padding: "14px",
                                    borderRadius: "10px",
                                    fontWeight: 700,
                                    fontSize: "1rem",
                                    border: "none",
                                    cursor: "pointer",
                                    display: 'flex',
                                    justifyContent: 'center',
                                    alignItems: 'center',
                                    gap: '8px'
                                }}
                            >
                                <Plus size={18} /> Create Vessel
                            </motion.button>
                        </div>
                    </form>

                    {/* Note Box */}
                    <div style={{
                        marginTop: "1.5rem",
                        padding: "1rem",
                        background: "rgba(0,0,0,0.2)",
                        borderRadius: "8px",
                        border: "1px solid var(--glass-border)",
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "10px"
                    }}>
                        <div style={{ color: "var(--accent)", marginTop: "2px" }}><i className="fa-regular fa-lightbulb"></i></div>
                        <p style={{ fontSize: "0.85rem", color: "var(--muted)", lineHeight: 1.5, margin: 0 }}>
                            <strong>Note:</strong> Accurately registering vessel capacity helps the AI optimize catch batch allocations and prevent overloading.
                        </p>
                    </div>
                </motion.div>

                {/* List Section */}
                <div style={{ marginBottom: "1rem" }}>
                    <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--text-on-dark)" }}>Registered Fleet</h3>
                </div>

                {loading && <p style={{ color: 'var(--accent)' }}>Loading...</p>}
                {error && <p style={{ color: 'var(--error)' }}>{error}</p>}

                <div className="log-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '20px', perspective: '1000px' }}>
                    {vessels.length === 0 ? (
                        <p style={{ color: "var(--muted)" }}>No vessels found. Register one above!</p>
                    ) : (
                        vessels.map((vessel, idx) => (
                            <motion.div 
                                key={vessel.id} 
                                className="glass-panel"
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.1 }}
                                whileHover={{ scale: 1.02, rotateX: 2, rotateY: -2 }}
                                style={{
                                    padding: "20px",
                                    borderRadius: "12px",
                                    transformStyle: 'preserve-3d'
                                }}
                            >
                                <div style={{ transform: 'translateZ(20px)' }}>
                                    <h3 style={{ margin: "0 0 10px 0", color: "var(--accent)", fontSize: '1.1rem' }}>{vessel.registration_number}</h3>
                                    <div style={{ fontSize: "0.9rem", color: "rgba(255,255,255,0.7)", display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <p><strong>Owner:</strong> <span style={{ color: 'var(--text-on-dark)' }}>{vessel.owner_name}</span></p>
                                        <p><strong>Type:</strong> <span style={{ color: 'var(--text-on-dark)' }}>{vessel.vessel_type}</span></p>
                                        <p><strong>Capacity:</strong> <span style={{ color: 'var(--text-on-dark)' }}>{vessel.capacity_kg} kg</span></p>
                                        <p><strong>Port:</strong> <span style={{ color: 'var(--text-on-dark)' }}>{vessel.home_port}</span></p>
                                    </div>
                                </div>
                                <div style={{ marginTop: "15px", paddingTop: "15px", borderTop: "1px solid var(--glass-border)", transform: 'translateZ(20px)' }}>
                                    <button
                                        onClick={() => handleDelete(vessel.id)}
                                        style={{
                                            background: "rgba(255, 107, 107, 0.1)",
                                            color: "var(--error)",
                                            border: "1px solid var(--error)",
                                            padding: "8px 12px",
                                            borderRadius: "6px",
                                            cursor: "pointer",
                                            fontSize: "0.85rem",
                                            fontWeight: 600,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '6px'
                                        }}
                                    >
                                        <i className="fa-solid fa-trash" /> Delete
                                    </button>
                                </div>
                            </motion.div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
