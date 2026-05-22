import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import { getAllSpecies, createSpecies } from "../api/speciesApi.js";
import { motion } from "framer-motion";
import { Fish, Plus } from "lucide-react";
import "../styles/logs.css";

export default function SpeciesPage() {
    const { token } = useAuth();
    const [species, setSpecies] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({
        name: "",
        category: "",
        avg_shelf_life_hours: "",
        ideal_temp_min: "",
        ideal_temp_max: "",
    });

    useEffect(() => {
        loadSpecies();
    }, []);

    async function loadSpecies() {
        setLoading(true);
        setError("");
        try {
            const data = await getAllSpecies(token);
            setSpecies(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
            setError("Failed to load species.");
        } finally {
            setLoading(false);
        }
    }

    async function handleCreate(e) {
        e.preventDefault();
        try {
            await createSpecies(
                {
                    ...form,
                    avg_shelf_life_hours: parseInt(form.avg_shelf_life_hours),
                    ideal_temp_min: parseFloat(form.ideal_temp_min),
                    ideal_temp_max: parseFloat(form.ideal_temp_max),
                },
                token
            );
            setShowForm(false);
            setForm({
                name: "",
                category: "",
                avg_shelf_life_hours: "",
                ideal_temp_min: "",
                ideal_temp_max: "",
            });
            loadSpecies();
        } catch (err) {
            console.error(err);
            alert("Failed to create species");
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
                        <Fish size={28} />
                    </div>
                    <div>
                        <h2 style={{ fontSize: "1.8rem", fontWeight: 700, color: "var(--text-on-dark)", marginBottom: "0.2rem" }}>
                            Species Management
                        </h2>
                        <p style={{ color: "var(--muted)", margin: 0 }}>
                            Configure fish species, retention policies, and storage parameters
                        </p>
                    </div>
                </motion.div>

                {/* Create Species Form Card */}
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
                        <Plus size={18} /> Add New Species
                    </h3>

                    <form onSubmit={handleCreate}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                            <div className="form-group" style={{ gridColumn: 'span 2' }}>
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Name <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    required
                                    value={form.name}
                                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                                    placeholder="e.g. Atlantic Cod"
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Category <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    required
                                    value={form.category}
                                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                                    placeholder="e.g. Demersal"
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Avg Shelf Life (hours) <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    type="number"
                                    required
                                    value={form.avg_shelf_life_hours}
                                    onChange={(e) => setForm({ ...form, avg_shelf_life_hours: e.target.value })}
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Ideal Temp Min (°C) <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    type="number"
                                    step="0.1"
                                    required
                                    value={form.ideal_temp_min}
                                    onChange={(e) => setForm({ ...form, ideal_temp_min: e.target.value })}
                                    style={{
                                        width: "100%", padding: "12px", borderRadius: "8px", border: "1px solid var(--glass-border)", outline: "none", background: "rgba(0,0,0,0.2)", color: "var(--text-on-dark)"
                                    }}
                                />
                            </div>
                            <div className="form-group">
                                <label style={{ fontWeight: 600, color: "var(--muted)", marginBottom: "8px", display: "block" }}>
                                    Ideal Temp Max (°C) <span style={{ color: "var(--error)" }}>*</span>
                                </label>
                                <input
                                    type="number"
                                    step="0.1"
                                    required
                                    value={form.ideal_temp_max}
                                    onChange={(e) => setForm({ ...form, ideal_temp_max: e.target.value })}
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
                                <Plus size={18} /> Create Species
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
                            <strong>Note:</strong> Temperature ranges are critical for spoilage analysis. Ensure these are accurate to industry standards.
                        </p>
                    </div>
                </motion.div>

                {/* List Section */}
                <div style={{ marginBottom: "1rem" }}>
                    <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--text-on-dark)" }}>Species Database</h3>
                </div>

                {loading && <p style={{ color: 'var(--accent)' }}>Loading...</p>}
                {error && <p style={{ color: 'var(--error)' }}>{error}</p>}

                <div className="log-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '20px', perspective: '1000px' }}>
                    {species.length === 0 ? (
                        <p style={{ color: 'var(--muted)' }}>No species found. Add one!</p>
                    ) : (
                        species.map((sp, idx) => (
                            <motion.div 
                                key={sp.id} 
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
                                <div className="log-info" style={{ transform: 'translateZ(20px)' }}>
                                    <h3 style={{ margin: "0 0 10px 0", color: "var(--accent)", fontSize: '1.1rem' }}>{sp.name}</h3>
                                    <div style={{ fontSize: "0.9rem", color: "rgba(255,255,255,0.7)", display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        <p><strong>Category:</strong> <span style={{ color: 'var(--text-on-dark)' }}>{sp.category}</span></p>
                                        <p><strong>Shelf Life:</strong> <span style={{ color: 'var(--text-on-dark)' }}>{sp.avg_shelf_life_hours} hours</span></p>
                                        <p><strong>Ideal Temp:</strong> <span style={{ color: 'var(--text-on-dark)' }}>{sp.ideal_temp_min}°C — {sp.ideal_temp_max}°C</span></p>
                                    </div>
                                </div>
                            </motion.div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
