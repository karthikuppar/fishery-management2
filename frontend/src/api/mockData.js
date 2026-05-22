const speciesBase = [
  { species: "Mackerel", base: 168 },
  { species: "Oil Sardine", base: 96 },
  { species: "Pomfret", base: 620 },
  { species: "Tiger Prawn", base: 780 },
  { species: "Ribbonfish", base: 210 },
  { species: "Seer Fish", base: 540 },
  { species: "Cuttlefish", base: 310 },
  { species: "Squid", base: 285 },
];

const harbourFactors = {
  Malpe: 1.04,
  Mangaluru: 1.08,
  Karwar: 0.98,
  Udupi: 1.01,
  Kundapur: 0.96,
};

const round = (value) => Math.round(value * 10) / 10;
const variance = (size = 0.08) => 1 + (Math.random() * size * 2 - size);

function makeSeries(base, harbourFactor = 1) {
  return Array.from({ length: 30 }, (_, index) => {
    const seasonal = 1 + Math.sin((index + 3) / 4) * 0.055;
    const dayNoise = variance(0.045);
    const date = new Date();
    date.setDate(date.getDate() - (29 - index));
    return {
      date: date.toISOString().slice(5, 10),
      harbour: Math.round(base * harbourFactor * seasonal * dayNoise),
      karnataka: Math.round(base * 1.01 * seasonal * variance(0.035)),
    };
  });
}

export function getMockMarketPrices(harbour = "Malpe") {
  const harbourFactor = harbourFactors[harbour] || 1;
  const rows = speciesBase.map(({ species, base }, index) => {
    const sevenDayAverage = Math.round(base * harbourFactor * variance(0.05));
    const yesterday = Math.round(sevenDayAverage * variance(0.045));
    const rallyBoost = species === "Mackerel" && harbour === "Malpe" ? 1.18 : 1;
    const today = Math.round(sevenDayAverage * variance(0.065) * rallyBoost);
    const changePercent = round(((today - yesterday) / yesterday) * 100);

    return {
      id: species.toLowerCase().replaceAll(" ", "-"),
      species,
      commodity: "Fish",
      market: `${harbour} Fish Market`,
      district: harbour,
      variety: species,
      grade: "Fresh",
      arrivalDate: new Date().toLocaleDateString("en-GB"),
      today,
      modalPrice: today * 100,
      pricePerKg: today,
      minPrice: Math.round(today * 0.88 * 100),
      maxPrice: Math.round(today * 1.12 * 100),
      minPerKg: Math.round(today * 0.88),
      maxPerKg: Math.round(today * 1.12),
      yesterday,
      sevenDayAverage,
      changePercent,
      rangePosition: Math.min(100, Math.max(0, 50 + changePercent * 4)),
      trend: makeSeries(base + index * 3, harbourFactor).slice(-7).map((point) => ({
        slot: point.date,
        price: point.harbour,
      })),
      history: makeSeries(base, harbourFactor),
    };
  });

  return {
    harbour,
    generatedAt: new Date().toISOString(),
    rows,
    alerts: rows
      .filter((row) => row.today > row.sevenDayAverage * 1.15)
      .map((row) => ({
        species: row.species,
        percent: Math.round(((row.today - row.sevenDayAverage) / row.sevenDayAverage) * 100),
        message: `${row.species} is ${Math.round(((row.today - row.sevenDayAverage) / row.sevenDayAverage) * 100)}% above average today - good time to sell`,
      })),
  };
}

export function getMockCoastalWeather(harbour = "Malpe") {
  return {
    harbour,
    windKph: Math.round(12 + Math.random() * 18),
    waveHeightM: round(0.7 + Math.random() * 1.8),
    tide: ["Rising", "High", "Falling"][Math.floor(Math.random() * 3)],
    advisory: "Moderate seas near the coast. Keep iced batches below 4C during unloading.",
    updatedAt: new Date().toISOString(),
  };
}

export function getMockAgentReply(message = "") {
  const lower = message.toLowerCase();
  const spoilageRisk = lower.includes("spoil") || lower.includes("fresh") ? 34 : 22;

  return {
    text:
      "Mackerel at Malpe is selling around Rs 168/kg today, about 18% above the 7-day average. Your iced batch looks saleable, but keep it under 3C and move it within 6 hours to hold freshness.",
    priceData: [
      { species: "Mackerel", price: 168, change: 18 },
      { species: "Oil Sardine", price: 96, change: -4 },
    ],
    spoilageData: {
      risk: spoilageRisk,
      label: spoilageRisk > 50 ? "Elevated spoilage risk" : "Low spoilage risk",
    },
  };
}
