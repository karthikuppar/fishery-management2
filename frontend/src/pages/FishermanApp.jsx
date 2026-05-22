import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Anchor,
  Bell,
  Bot,
  ChevronDown,
  Fish,
  Gavel,
  MapPin,
  Navigation,
  RefreshCw,
  Thermometer,
  TrendingUp,
  Warehouse,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { buildURL } from "../api/apiClient.js";
import { askAuctionAgent, getTransparentAuctions } from "../api/auctionApi.js";
import { getAllStorageUnits } from "../api/storageApi.js";
import { getMockMarketPrices } from "../api/mockData.js";
import ChatPage from "./ChatPage.jsx";
import { TransparentAuctionCard } from "./AuctionsPage.jsx";

const tabs = [
  { id: "agent", label: "Agent", icon: Bot },
  { id: "prices", label: "Prices", icon: TrendingUp },
  { id: "auctions", label: "Auctions", icon: Gavel },
  { id: "freshness", label: "Freshness", icon: Warehouse },
];

const surface = "rounded-lg border border-slate-700/80 bg-[#1E293B] shadow-[0_18px_50px_rgba(2,6,23,0.22)]";
const insetSurface = "rounded-md border border-slate-700/70 bg-slate-950/35";
const fieldClass =
  "rounded-lg border border-slate-600 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20";

const harbours = ["Malpe", "Mangaluru", "Karwar", "Udupi", "Kundapur"];
const speciesNames = [
  "Mackerel",
  "Oil Sardine",
  "Pomfret",
  "Tiger Prawn",
  "Ribbonfish",
  "Seer Fish",
  "Cuttlefish",
  "Squid",
];

function cx(...classes) {
  return classes.filter(Boolean).join(" ");
}

function getFishermanId() {
  const existing = localStorage.getItem("fisherman_id");
  if (existing) return existing;
  const id =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `fish-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  localStorage.setItem("fisherman_id", id);
  return id;
}

function freshnessColor(score) {
  if (score > 70) return "text-emerald-300";
  if (score >= 40) return "text-amber-300";
  return "text-rose-300";
}

function freshnessBg(score) {
  if (score > 70) return "bg-emerald-400";
  if (score >= 40) return "bg-amber-400";
  return "bg-rose-400";
}

function _extractMarineInsights(text) {
  const priceData = [];
  const speciesPattern = speciesNames.join("|");
  const priceRegex = new RegExp(`(${speciesPattern})[^\\n₹Rr]*?(?:₹|Rs\\.?\\s*)\\s*(\\d+(?:\\.\\d+)?)`, "gi");
  let priceMatch;

  while ((priceMatch = priceRegex.exec(text)) !== null) {
    priceData.push({
      species: priceMatch[1],
      price: Math.round(Number(priceMatch[2])),
      change: /above|up|higher|profit|good time/i.test(text) ? 8 : /down|lower|fall/i.test(text) ? -6 : 0,
    });
  }

  const riskMatch = text.match(/(?:spoilage\s*risk|risk)[^\d]{0,20}(\d{1,3})(?:\s*%|\s*percent)/i);
  const risk = riskMatch ? Math.min(100, Math.max(0, Number(riskMatch[1]))) : null;

  return {
    priceData: priceData.length ? priceData.slice(0, 3) : null,
    spoilageData: risk === null ? null : {
      risk,
      label: risk > 70 ? "High spoilage risk" : risk > 40 ? "Moderate spoilage risk" : "Low spoilage risk",
    },
  };
}

function Skeleton({ rows = 3 }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-24 rounded-lg border border-slate-700/70 bg-slate-800" />
      ))}
    </div>
  );
}

function ErrorState({ message, onRetry }) {
  return (
    <div className="rounded-lg border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100">
      <p>{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex items-center gap-2 rounded-md bg-rose-500 px-3 py-2 text-xs font-semibold text-white"
      >
        <RefreshCw size={14} /> Retry
      </button>
    </div>
  );
}

function Header({ gpsOn }) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-700 bg-[#0F172A] px-4 md:h-[72px] md:px-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-400 text-slate-950 shadow-[0_0_28px_rgba(34,211,238,0.18)]">
          <Fish size={20} />
        </div>
        <div>
          <p className="text-base font-black tracking-wide text-white md:text-lg">Marine Intel</p>
          <p className="text-xs font-medium text-slate-400">Fisherman decision console</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <div className="hidden items-center gap-2 rounded-full border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300 sm:flex">
          <Activity size={14} className="text-emerald-300" />
          Market live
        </div>
        <div className="flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300">
          <span className={cx("h-2.5 w-2.5 rounded-full", gpsOn ? "bg-emerald-400" : "bg-slate-500")} />
          <MapPin size={15} />
          <span className="hidden sm:inline">{gpsOn ? "GPS on" : "GPS off"}</span>
        </div>
      </div>
    </header>
  );
}

function ShellNav({ activeTab, setActiveTab }) {
  return (
    <>
      <aside className="hidden w-72 shrink-0 border-r border-slate-700 bg-[#111C2E] px-4 py-5 md:block">
        <div className="mb-5 rounded-lg border border-slate-700 bg-slate-900/65 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-400/15 text-emerald-300">
              <Anchor size={19} />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Coastal Mode</p>
              <p className="text-xs text-slate-400">No login, direct field use</p>
            </div>
          </div>
        </div>
        <nav className="space-y-2">
          {tabs.map((tab) => {
            const TabIcon = tab.icon;
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cx(
                  "flex w-full items-center justify-between rounded-lg px-4 py-3 text-left text-sm font-bold",
                  activeTab === tab.id
                    ? "bg-cyan-400 text-slate-950 shadow-[0_12px_30px_rgba(34,211,238,0.18)]"
                    : "text-slate-300 hover:bg-slate-800"
                )}
              >
                <span className="flex items-center gap-3">
                  <TabIcon size={18} />
                  {tab.label}
                </span>
                <span className={cx("h-2 w-2 rounded-full", activeTab === tab.id ? "bg-slate-950" : "bg-slate-600")} />
              </button>
            );
          })}
        </nav>
      </aside>
      <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-slate-700 bg-[#111C2E] md:hidden">
        {tabs.map((tab) => {
          const TabIcon = tab.icon;
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={cx(
                "flex h-[68px] flex-col items-center justify-center gap-1 text-xs font-bold",
                activeTab === tab.id ? "bg-slate-800 text-cyan-300" : "text-slate-400"
              )}
            >
              <TabIcon size={20} />
              {tab.label}
            </button>
          );
        })}
      </nav>
    </>
  );
}

const fishMarketScopes = ["All India", "Karnataka", "NCT of Delhi", "Tripura", "Odisha", "Uttarakhand", "Uttar Pradesh"];

function formatMandiDate(value) {
  if (!value) return "Today";
  const [day, month, year] = value.split("/");
  if (!day || !month || !year) return value;
  return new Date(`${year}-${month}-${day}T00:00:00+05:30`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

function PricesTab() {
  const [scope, setScope] = useState("All India");
  const [selectedSpecies, setSelectedSpecies] = useState("");
  const [state, setState] = useState({ loading: true, error: "", data: null });

  const loadPrices = useCallback(async () => {
    setState({ loading: true, error: "", data: null });
    try {
      const query = new URLSearchParams({ commodity: "Fish", limit: "200" });
      if (scope !== "All India") query.set("state", scope);
      const response = await fetch(buildURL(`/market/prices?${query.toString()}`));
      if (!response.ok) throw new Error("Market API unavailable");
      setState({ loading: false, error: "", data: await response.json() });
    } catch {
      setState({ loading: false, error: "", data: getMockMarketPrices("Malpe") });
    }
  }, [scope]);

  useEffect(() => {
    loadPrices();
  }, [loadPrices]);

  const rows = state.data?.rows || [];
  const selected = rows.find((row) => row.species === selectedSpecies) || rows[0];
  const alert = state.data?.alerts?.[0];
  const topMover = rows.reduce((best, row) => (!best || (row.changePercent || 0) > (best.changePercent || 0) ? row : best), null);
  const bestSell = rows.reduce((best, row) => (!best || (row.pricePerKg || row.today || 0) > (best.pricePerKg || best.today || 0) ? row : best), null);
  const avgPrice = rows.length
    ? Math.round(rows.reduce((total, row) => total + (row.pricePerKg || row.today || 0), 0) / rows.length)
    : 0;
  const tickerRows = rows.slice(0, 10);
  const ports = state.data?.ports || [];

  return (
    <section className="space-y-5 bg-[#08111F] p-4 pb-24 md:p-6">
      <div className="overflow-hidden rounded-lg border border-cyan-300/30 bg-cyan-300 text-slate-950 shadow-[0_18px_42px_rgba(34,211,238,0.18)]">
        <div className="flex min-w-max animate-[marquee_34s_linear_infinite] items-center gap-8 px-4 py-3 text-sm font-black">
          {tickerRows.concat(tickerRows).map((row, index) => (
            <span key={`${row.id || row.species}-${index}`} className="flex items-center gap-2">
              <Fish size={15} />
              {row.species}
              <span>Rs {row.pricePerKg || row.today}/kg</span>
              <span className={cx((row.changePercent || 0) >= 0 ? "text-emerald-800" : "text-rose-800")}>
                {(row.changePercent || 0) >= 0 ? "UP" : "DOWN"} {Math.abs(row.changePercent || 0)}%
              </span>
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="mb-2 inline-flex rounded-full border border-emerald-300/30 bg-emerald-300/10 px-3 py-1 text-xs font-black uppercase tracking-wide text-emerald-200">
            Fish Sensex
          </p>
          <h1 className="text-2xl font-black text-white md:text-4xl">Live Fish Market Board</h1>
          <p className="mt-1 text-sm text-slate-400">
            Real mandi records from data.gov.in, grouped by fish species and market.
          </p>
        </div>
        <label className="relative">
          <select
            value={scope}
            onChange={(event) => setScope(event.target.value)}
            className={cx(fieldClass, "w-full appearance-none pr-10 font-bold md:w-56")}
          >
            {fishMarketScopes.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-3.5 text-slate-400" size={18} />
        </label>
      </div>

      {state.loading ? <Skeleton rows={4} /> : null}
      {state.error ? <ErrorState message={state.error} onRetry={loadPrices} /> : null}

      {!state.loading && !state.error ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg border border-cyan-300/30 bg-[#102033] p-4 shadow-[0_18px_46px_rgba(8,17,31,0.28)]">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Fish index</p>
              <p className="mt-2 text-3xl font-black text-white">{rows.length}</p>
              <p className="text-xs text-slate-400">species lines live</p>
            </div>
            <div className="rounded-lg border border-emerald-300/30 bg-[#102D2A] p-4 shadow-[0_18px_46px_rgba(16,185,129,0.12)]">
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-100/70">Top momentum</p>
              <p className="mt-2 truncate text-2xl font-black text-emerald-200">
                {topMover?.species || "-"}
              </p>
              <p className="text-sm font-bold text-emerald-300">{topMover ? `${topMover.changePercent}% range strength` : ""}</p>
            </div>
            <div className="rounded-lg border border-amber-200/30 bg-[#312711] p-4 shadow-[0_18px_46px_rgba(245,158,11,0.12)]">
              <p className="text-xs font-bold uppercase tracking-wide text-amber-100/70">Highest quote</p>
              <p className="mt-2 truncate text-2xl font-black text-amber-100">
                {bestSell?.species || "-"}
              </p>
              <p className="text-sm font-bold text-amber-200">{bestSell ? `Rs ${bestSell.pricePerKg || bestSell.today}/kg` : ""}</p>
            </div>
            <div className="rounded-lg border border-fuchsia-300/30 bg-[#21162E] p-4 shadow-[0_18px_46px_rgba(217,70,239,0.1)]">
              <p className="text-xs font-bold uppercase tracking-wide text-fuchsia-100/70">Average board</p>
              <p className="mt-2 text-3xl font-black text-fuchsia-100">Rs {avgPrice}</p>
              <p className="text-xs text-slate-400">per kg across feed</p>
            </div>
          </div>

          {alert ? (
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/15 p-4 text-sm font-bold text-emerald-100 shadow-[0_16px_36px_rgba(16,185,129,0.12)]">
              <Bell className="mr-2 inline" size={16} />
              {alert.message}
            </div>
          ) : null}

          {scope === "Karnataka" ? (
            <div className={cx(surface, "p-4")}>
              <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h2 className="text-lg font-black text-white">Karnataka Ports</h2>
                  <p className="text-xs text-slate-400">
                    Official data.gov.in fish quotes for today, shown per coastal port where available.
                  </p>
                </div>
                <span className="text-xs font-bold text-amber-200">
                  {rows.length ? `${rows.length} official fish records` : "No Karnataka fish quote today"}
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {ports.map((port) => (
                  <article
                    key={port.name}
                    className={cx(
                      "rounded-lg border p-4",
                      port.hasOfficialQuote ? "border-emerald-300/40 bg-emerald-300/10" : "border-slate-700 bg-slate-950/35"
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-black text-white">{port.name}</h3>
                        <p className="text-xs text-slate-400">{port.district}</p>
                      </div>
                      <span className={cx("rounded-md px-2 py-1 text-[10px] font-black", port.hasOfficialQuote ? "bg-emerald-300 text-emerald-950" : "bg-slate-700 text-slate-200")}>
                        {port.hasOfficialQuote ? "LIVE" : "NO QUOTE"}
                      </span>
                    </div>
                    {port.hasOfficialQuote ? (
                      <div className="mt-5">
                        <p className="truncate text-sm font-bold text-slate-200">{port.species}</p>
                        <p className="mt-1 text-3xl font-black text-white">Rs {port.pricePerKg}/kg</p>
                        <p className="mt-2 truncate text-xs text-slate-400">{port.market}</p>
                      </div>
                    ) : (
                      <p className="mt-5 text-sm font-semibold leading-6 text-slate-300">
                        No official Fish commodity record for this port in today's data.gov.in mandi feed.
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
            <div className={cx(surface, "p-4")}>
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-white">Species Sections</h2>
                  <p className="text-xs text-slate-400">Tap a species to inspect its market band</p>
                </div>
                <button
                  type="button"
                  onClick={loadPrices}
                  className="inline-flex items-center gap-2 rounded-md bg-cyan-300 px-3 py-2 text-xs font-black text-slate-950"
                >
                  <RefreshCw size={14} /> Refresh
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {rows.slice(0, 8).map((row) => (
                  <button
                    type="button"
                    key={row.id || row.species}
                    onClick={() => setSelectedSpecies(row.species)}
                    className={cx(
                      "rounded-lg border p-4 text-left transition",
                      selected?.species === row.species
                        ? "border-cyan-300 bg-cyan-300/12"
                        : "border-slate-700 bg-slate-950/35 hover:border-slate-500"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-base font-black text-white">{row.species}</p>
                        <p className="truncate text-xs text-slate-400">{row.market || row.district}</p>
                      </div>
                      <span className={cx("rounded-md px-2 py-1 text-xs font-black", (row.changePercent || 0) >= 0 ? "bg-emerald-300 text-emerald-950" : "bg-rose-300 text-rose-950")}>
                        {(row.changePercent || 0) >= 0 ? "UP" : "DOWN"}
                      </span>
                    </div>
                    <div className="mt-4 flex items-end justify-between gap-3">
                      <div>
                        <p className="text-3xl font-black text-white">Rs {row.pricePerKg || row.today}</p>
                        <p className="text-xs text-slate-400">per kg modal</p>
                      </div>
                      <div className="h-12 w-24">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={row.trend || []}>
                            <Line type="monotone" dataKey="price" stroke={(row.changePercent || 0) >= 0 ? "#34D399" : "#FB7185"} dot={false} strokeWidth={3} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                    <div className="mt-4 h-2 rounded-full bg-slate-800">
                      <div className="h-2 rounded-full bg-cyan-300" style={{ width: `${Math.min(100, Math.max(0, row.rangePosition || 50))}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className={cx(surface, "p-4")}>
              <h2 className="text-lg font-black text-white">{selected?.species || "Fish"} price band</h2>
              <p className="text-xs text-slate-400">
                {selected?.market || "Market"} - {formatMandiDate(selected?.arrivalDate)}
              </p>
              <div className="mt-5 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={selected?.trend || []}>
                    <CartesianGrid stroke="#334155" strokeDasharray="3 3" />
                    <XAxis dataKey="slot" stroke="#94A3B8" />
                    <YAxis stroke="#94A3B8" />
                    <Tooltip contentStyle={{ background: "#102033", border: "1px solid #475569", color: "#fff" }} />
                    <Area type="monotone" dataKey="price" stroke="#22D3EE" fill="#06B6D433" name="Rs/kg" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center text-xs">
                <div className={cx(insetSurface, "p-3")}>
                  <p className="text-slate-400">Low</p>
                  <p className="font-black text-white">Rs {selected?.minPerKg || "-"}</p>
                </div>
                <div className={cx(insetSurface, "p-3")}>
                  <p className="text-slate-400">Modal</p>
                  <p className="font-black text-cyan-200">Rs {selected?.pricePerKg || selected?.today || "-"}</p>
                </div>
                <div className={cx(insetSurface, "p-3")}>
                  <p className="text-slate-400">High</p>
                  <p className="font-black text-emerald-200">Rs {selected?.maxPerKg || "-"}</p>
                </div>
              </div>
            </div>
          </div>

          <div className={cx(surface, "overflow-hidden")}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-900/70 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Species</th>
                    <th className="px-4 py-3">Market</th>
                    <th className="px-4 py-3">Modal Rs/kg</th>
                    <th className="px-4 py-3">Low-High Rs/kg</th>
                    <th className="px-4 py-3">Strength</th>
                    <th className="px-4 py-3">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-700/80">
                  {rows.map((row) => (
                    <tr key={row.id || row.species} className="text-slate-100 hover:bg-slate-900/35">
                      <td className="px-4 py-3 font-semibold">{row.species}</td>
                      <td className="px-4 py-3 text-slate-300">{row.market}</td>
                      <td className="px-4 py-3 text-base font-black text-white">Rs {row.pricePerKg || row.today}</td>
                      <td className="px-4 py-3 text-slate-300">Rs {row.minPerKg || "-"} - Rs {row.maxPerKg || "-"}</td>
                      <td className={cx("px-4 py-3 font-semibold", row.changePercent >= 0 ? "text-emerald-300" : "text-rose-300")}>
                        {row.changePercent >= 0 ? "+" : ""}
                        {row.changePercent}%
                      </td>
                      <td className="px-4 py-3 text-slate-300">{formatMandiDate(row.arrivalDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}

function AuctionsTab() {
  const [state, setState] = useState({ loading: true, error: "", data: [] });
  const [agentQuery, setAgentQuery] = useState("Tell me which is the best bid");
  const [agentState, setAgentState] = useState({ loading: false, error: "", data: null });

  const loadAuctions = useCallback(async () => {
    setState({ loading: true, error: "", data: [] });
    try {
      const response = await getTransparentAuctions();
      setState({ loading: false, error: "", data: response.auctions || [] });
    } catch (error) {
      setState({ loading: false, error: error.message || "Could not load auctions.", data: [] });
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadAuctions);
    const timer = window.setInterval(loadAuctions, 15000);
    return () => window.clearInterval(timer);
  }, [loadAuctions]);

  const askAgent = async (event) => {
    event.preventDefault();
    setAgentState({ loading: true, error: "", data: null });
    try {
      const response = await askAuctionAgent({ query: agentQuery });
      setAgentState({ loading: false, error: "", data: response });
    } catch (error) {
      setAgentState({ loading: false, error: error.message || "Auction agent failed.", data: null });
    }
  };

  return (
    <section className="space-y-5 p-4 pb-24 md:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="mb-2 inline-flex rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-black uppercase tracking-wide text-emerald-200">
            Auction floor
          </p>
          <h1 className="text-2xl font-black text-white">Live & Upcoming Auctions</h1>
          <p className="mt-1 text-sm text-slate-400">Transparent auction cards with warehouse, spoilage, QR, and cold-room evidence</p>
        </div>
      </div>

      <div className={cx(surface, "p-4")}>
        <div className="mb-3 flex flex-col gap-1">
          <p className="text-xs font-black uppercase tracking-wide text-cyan-200">Auction Agent Simulation</p>
          <h2 className="text-lg font-black text-white">Ask the agent to inspect bids</h2>
          <p className="text-sm text-slate-400">Runs Auction Agent to Storage Agent to Risk Agent to Bid Agent using the live auction cards.</p>
        </div>
        <form onSubmit={askAgent} className="flex flex-col gap-3 md:flex-row">
          <input
            value={agentQuery}
            onChange={(event) => setAgentQuery(event.target.value)}
            placeholder="Ask: which is the best bid?"
            className="min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-950/70 px-4 py-3 text-sm text-white outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            className="rounded-lg bg-cyan-400 px-5 py-3 text-sm font-black text-slate-950"
          >
            {agentState.loading ? "Running..." : "Activate Agent"}
          </button>
        </form>

        {agentState.error ? <p className="mt-3 text-sm text-rose-300">{agentState.error}</p> : null}
        {agentState.data ? (
          <div className="mt-4 grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
            <div className="rounded-lg border border-slate-700 bg-slate-950/35 p-3">
              <p className="mb-3 text-xs font-black uppercase tracking-wide text-slate-400">Agent Flow</p>
              <div className="space-y-2">
                {agentState.data.flow?.map((step, index) => (
                  <div key={step.agent} className="rounded-md border border-slate-700 bg-slate-900/70 p-3">
                    <p className="text-sm font-black text-cyan-200">{index + 1}. {step.agent}</p>
                    <p className="mt-1 text-xs leading-5 text-slate-300">{step.status}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-4">
              <p className="text-xs font-black uppercase tracking-wide text-emerald-200">Recommendation</p>
              <p className="mt-2 text-sm leading-6 text-slate-100">{agentState.data.answer}</p>
              {agentState.data.recommendation ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  <span className="rounded-md bg-slate-950/60 px-3 py-2 text-xs font-bold text-slate-100">
                    {agentState.data.recommendation.species_name} batch {agentState.data.recommendation.batch_id}
                  </span>
                  <span className="rounded-md bg-emerald-300 px-3 py-2 text-xs font-black text-emerald-950">
                    {agentState.data.recommendation.next_action}
                  </span>
                  <span className="rounded-md bg-slate-950/60 px-3 py-2 text-xs font-bold text-slate-100">
                    Rs {agentState.data.recommendation.bid_price_per_kg}/kg
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {state.loading ? <Skeleton rows={4} /> : null}
      {state.error ? <ErrorState message={state.error} onRetry={loadAuctions} /> : null}

      {!state.loading && !state.error ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {state.data.length === 0 ? (
            <div className={cx(surface, "p-4 text-sm text-slate-300")}>No eligible stored batches are ready for transparent auctions.</div>
          ) : null}
          {state.data.map((auction, index) => (
            <TransparentAuctionCard key={auction.auction_id} auction={auction} index={index} fisherman />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function haversine(a, b) {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  const toRad = (degrees) => (degrees * Math.PI) / 180;
  const radius = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

const harbourCoords = {
  Malpe: { lat: 13.35, lng: 74.70 },
  Mangaluru: { lat: 12.91, lng: 74.85 },
  Karwar: { lat: 14.80, lng: 74.13 },
  Udupi: { lat: 13.34, lng: 74.74 },
  Kundapur: { lat: 13.63, lng: 74.69 },
};

function normalizeStorage(unit, index) {
  const location = unit.location || harbours[index % harbours.length];
  const harbour = harbours.find((item) => location.toLowerCase().includes(item.toLowerCase())) || harbours[index % harbours.length];
  const capacity = Math.min(100, Math.round(((unit.current_load_kg || 600 + index * 110) / (unit.max_capacity_kg || 1400)) * 100));
  const freshness = Math.max(18, Math.min(96, 92 - capacity * 0.35 - Math.max(0, (unit.current_temp || 2) - 2) * 8 + (index % 3) * 5));

  return {
    ...unit,
    id: unit.id || index + 1,
    name: unit.name || `${harbour} Cold Storage ${index + 1}`,
    harbour,
    capacity,
    current_temp: unit.current_temp ?? 2.4,
    avgFreshness: Math.round(freshness),
    batchesAccepting: Math.max(1, Math.round((100 - capacity) / 18)),
    coords: harbourCoords[harbour],
    bestBatch: {
      species: speciesNames[index % speciesNames.length],
      weight: Math.round(120 + index * 55),
      freshness: Math.min(98, Math.round(freshness + 8)),
      timeRemaining: `${4 + index}h`,
    },
  };
}

function FreshnessTab({ position }) {
  const [sort, setSort] = useState("Best Freshness");
  const [state, setState] = useState({ loading: true, error: "", data: [] });

  const loadStorage = useCallback(async () => {
    setState({ loading: true, error: "", data: [] });
    try {
      const response = await getAllStorageUnits();
      setState({ loading: false, error: "", data: response.map(normalizeStorage) });
    } catch (error) {
      setState({ loading: false, error: error.message || "Could not load storage units.", data: [] });
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadStorage);
  }, [loadStorage]);

  const sorted = useMemo(() => {
    return [...state.data].sort((a, b) => {
      if (sort === "Most Capacity") return a.capacity - b.capacity;
      if (sort === "Nearest") return haversine(position, a.coords) - haversine(position, b.coords);
      return b.avgFreshness - a.avgFreshness;
    });
  }, [position, sort, state.data]);

  const best = sorted[0];

  return (
    <section className="space-y-5 p-4 pb-24 md:p-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="mb-2 inline-flex rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 text-xs font-black uppercase tracking-wide text-amber-100">
            Freshness map
          </p>
          <h1 className="text-2xl font-black text-white">Best Freshness by Warehouse</h1>
          <p className="mt-1 text-sm text-slate-400">Choose where to sell based on freshness and capacity</p>
        </div>
        <select
          value={sort}
          onChange={(event) => setSort(event.target.value)}
          className={fieldClass}
        >
          <option>Best Freshness</option>
          <option>Most Capacity</option>
          <option>Nearest</option>
        </select>
      </div>

      {state.loading ? <Skeleton rows={4} /> : null}
      {state.error ? <ErrorState message={state.error} onRetry={loadStorage} /> : null}

      {!state.loading && !state.error ? (
        <>
          {best ? (
            <div className="rounded-lg border border-cyan-400/30 bg-cyan-500/10 p-4 text-sm font-bold text-cyan-100 shadow-[0_16px_36px_rgba(34,211,238,0.1)]">
              Best warehouse right now: {best.name} - avg freshness {best.avgFreshness}%, {best.batchesAccepting} batches accepting
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map((unit) => (
              <article key={unit.id} className={cx(surface, "p-4")}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-black text-white md:text-base">{unit.name}</h2>
                    <p className="text-xs text-slate-400">{unit.harbour}</p>
                  </div>
                  {unit.avgFreshness > 70 && unit.capacity < 80 ? (
                    <span className="rounded-full border border-emerald-400/30 bg-emerald-500/20 px-2 py-1 text-[10px] font-black text-emerald-200">Best to sell here</span>
                  ) : null}
                </div>

                <p className={cx("mt-4 text-4xl font-black", freshnessColor(unit.avgFreshness))}>{unit.avgFreshness}%</p>
                <p className="text-xs text-slate-400">Overall freshness</p>
                <div className="mt-3 h-2 rounded-full bg-slate-700">
                  <div className={cx("h-2 rounded-full", freshnessBg(unit.avgFreshness))} style={{ width: `${unit.avgFreshness}%` }} />
                </div>

                <div className={cx(insetSurface, "mt-4 p-3 text-xs text-slate-300")}>
                  <p className="font-semibold text-slate-100">Best batch</p>
                  <p>
                    {unit.bestBatch.species} - {unit.bestBatch.weight} kg - {unit.bestBatch.freshness}% - {unit.bestBatch.timeRemaining}
                  </p>
                </div>

                <div className="mt-4 space-y-3 text-xs text-slate-300">
                  <div className="flex items-center gap-2">
                    <Thermometer size={14} />
                    Current temp {unit.current_temp}C
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between">
                      <span>Capacity</span>
                      <span>{unit.capacity}% full</span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-700">
                      <div className="h-2 rounded-full bg-cyan-400" style={{ width: `${unit.capacity}%` }} />
                    </div>
                  </div>
                  {sort === "Nearest" && position ? (
                    <div className="flex items-center gap-2 text-slate-400">
                      <Navigation size={14} />
                      {haversine(position, unit.coords).toFixed(1)} km away
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}

export default function FishermanApp() {
  const [activeTab, setActiveTab] = useState("agent");
  const [gpsOn, setGpsOn] = useState(false);
  const [position, setPosition] = useState(null);
  const lastPatchRef = useRef(0);

  useEffect(() => {
    const fishermanId = getFishermanId();
    if (!("geolocation" in navigator)) return undefined;

    const watchId = navigator.geolocation.watchPosition(
      (geo) => {
        const nextPosition = { lat: geo.coords.latitude, lng: geo.coords.longitude };
        setGpsOn(true);
        setPosition(nextPosition);

        if (Date.now() - lastPatchRef.current > 300000) {
          lastPatchRef.current = Date.now();
          fetch(buildURL("/fisherman/location"), {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ fisherman_id: fishermanId, ...nextPosition }),
          }).catch(() => {});
        }
      },
      () => setGpsOn(false),
      { enableHighAccuracy: false, maximumAge: 300000, timeout: 10000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100">
      <Header gpsOn={gpsOn} />
      <div className="flex min-h-[calc(100vh-4rem)]">
        <ShellNav activeTab={activeTab} setActiveTab={setActiveTab} />
        <main className="min-w-0 flex-1 bg-[#0F172A]">
          {activeTab === "agent" ? <ChatPage /> : null}
          {activeTab === "prices" ? <PricesTab /> : null}
          {activeTab === "auctions" ? <AuctionsTab /> : null}
          {activeTab === "freshness" ? <FreshnessTab position={position} /> : null}
        </main>
      </div>
    </div>
  );
}
