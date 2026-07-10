"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import {
  Calculator,
  Fuel,
  DollarSign,
  AlertTriangle,
  CheckCircle,
  Plus,
  Trash2,
  ChevronRight,
  ChevronLeft,
  Navigation,
  Save,
  BarChart3,
  Scale,
  CloudLightning,
  Loader2,
  MapPin,
  X, // Imeongezwa kufunga modal
  Eye, // Imeongezwa kwa ajili ya batani ya jedwali
} from "lucide-react";

interface CostExpense {
  category: "Road Tolls" | "Allowances" | "Border Expenses" | "Others";
  amount: number;
  description: string;
}

interface RouteLeg {
  start_point: string;
  end_point: string;
  stopover_point?: string;
  is_loaded: boolean;
  distance_km: number;
  fuel_price_per_liter: number;
  allocated_fuel_liters: number;
  applied_rate: number;
}

interface HistoricalRange {
  range: string;
  count: number;
  avgCost: number;
  avgProfit: number;
}

export default function TripAssessmentTab() {
  const [currentStep, setCurrentStep] = useState(1);

  // --- REVENUE STATES ---
  const [ratePerTon, setRatePerTon] = useState("");
  const [tonnage, setTonnage] = useState("30");
  const [grossRevenue, setGrossRevenue] = useState(0);

  // --- ROUTE & LEGS STATES ---
  const [tripType, setTripType] = useState<"one-way" | "multi-leg">("one-way");
  const [legs, setLegs] = useState<RouteLeg[]>([]);
  const [startPoint, setStartPoint] = useState("");
  const [endPoint, setEndPoint] = useState("");
  const [stopoverPoint, setStopoverPoint] = useState("");
  const [isLoaded, setIsLoaded] = useState(true);
  const [distanceKm, setDistanceKm] = useState("");
  const [fuelPrice, setFuelPrice] = useState("3,200");
  const [allocatedFuel, setAllocatedFuel] = useState("");

  // GOOGLE API LOADING STATE
  const [fetchingGoogleDistance, setFetchingGoogleDistance] = useState(false);

  // REAL DB RATES
  const [dbLoadedRate, setDbLoadedRate] = useState(0.5);
  const [dbEmptyRate, setDbEmptyRate] = useState(0.3);

  // --- EXPENSES STATES ---
  const [expenses, setExpenses] = useState<CostExpense[]>([]);
  const [expCategory, setExpCategory] =
    useState<CostExpense["category"]>("Allowances");
  const [expAmount, setExpAmount] = useState("");
  const [expDesc, setExpDesc] = useState("");

  // --- ANALYTICS & SAVE STATES ---
  const [isSaving, setIsSaving] = useState(false);
  const [historicalRanges, setHistoricalRanges] = useState<HistoricalRange[]>(
    [],
  );
  const [expenseBenchmarkMsg, setExpenseBenchmarkMsg] = useState("");

  // --- MPYA: STATES ZA HISTORIA, PAGINATION NA MODAL ---
  const [savedTrips, setSavedTrips] = useState<any[]>([]);
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const tripsPerPage = 5;
  const [selectedTrip, setSelectedTrip] = useState<any | null>(null);

  const parseRawNumber = (commaString: string): number => {
    if (!commaString) return 0;
    const clean = commaString.replace(/,/g, "");
    const parsed = parseFloat(clean);
    return isNaN(parsed) ? 0 : parsed;
  };

  const formatWithCommas = (value: string) => {
    const clean = value.replace(/\D/g, "");
    if (!clean) return "";
    return Number(clean).toLocaleString();
  };

  useEffect(() => {
    const rawRate = parseRawNumber(ratePerTon);
    const tons = parseFloat(tonnage) || 0;
    setGrossRevenue(rawRate * tons);
  }, [ratePerTon, tonnage]);

  const fetchFuelRates = async () => {
    try {
      const { data, error } = await supabase.from("fuel_rates").select("*");
      if (!error && data) {
        const loaded = data.find((r) => r.rate_type === "Loaded");
        const empty = data.find((r) => r.rate_type === "Empty");
        if (loaded) setDbLoadedRate(Number(loaded.rate_value) || 0.5);
        if (empty) setDbEmptyRate(Number(empty.rate_value) || 0.3);
      }
    } catch (e) {
      console.error("Using default rates due to DB delay");
    }
  };

  const fetchHistoricalAnalytics = async () => {
    try {
      const { data, error } = await supabase.from("trips_assessed").select("*");
      if (error || !data) return;

      const rangesTemplate = [
        { range: "0 - 300 KM", min: 0, max: 300, trips: [] as any[] },
        { range: "301 - 700 KM", min: 301, max: 700, trips: [] as any[] },
        { range: "701 - 1000 KM", min: 701, max: 1000, trips: [] as any[] },
        { range: "1001+ KM", min: 1001, max: 99999, trips: [] as any[] },
      ];

      data.forEach((trip) => {
        const dist = trip.total_distance || 0;
        const bucket = rangesTemplate.find(
          (b) => dist >= b.min && dist <= b.max,
        );
        if (bucket) bucket.trips.push(trip);
      });

      const computedRanges: HistoricalRange[] = rangesTemplate.map((b) => {
        const count = b.trips.length;
        const avgCost =
          count > 0
            ? b.trips.reduce((s, t) => s + (t.total_cost || 0), 0) / count
            : 0;
        const avgProfit =
          count > 0
            ? b.trips.reduce((s, t) => s + (t.net_profit || 0), 0) / count
            : 0;
        return { range: b.range, count, avgCost, avgProfit };
      });

      setHistoricalRanges(computedRanges);
    } catch (e) {
      console.error(e);
    }
  };

  // MPYA: Kazi ya kuvuta orodha ya safari zote zilizohifadhiwa DB
  const fetchSavedTripsList = async () => {
    setLoadingTrips(true);
    try {
      const { data, error } = await supabase
        .from("trips_assessed")
        .select("*")
        .order("created_at", { ascending: false });
      if (!error && data) {
        setSavedTrips(data);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingTrips(false);
    }
  };

  useEffect(() => {
    fetchFuelRates();
    fetchHistoricalAnalytics();
    fetchSavedTripsList(); // Kuvuta historia wakati wa kuanza app
  }, []);

  useEffect(() => {
    const totalDist = legs.reduce((sum, leg) => sum + leg.distance_km, 0);
    const matchingRange = historicalRanges.find(
      (r) => totalDist > 700 && r.range.includes("701"),
    );

    if (totalDist >= 700) {
      const extraMsg =
        matchingRange && matchingRange.count > 0
          ? ` Kulingana na safari zako zilizopita, wastani wa gharama kwenye umbali huu ni TSh ${Math.round(matchingRange.avgCost).toLocaleString()}.`
          : " Wastani wa gharama za njiani huwa ni karibia TSh 2,500,000.";
      setExpenseBenchmarkMsg(
        `⚠️ Ushauri wa Mfumo: Safari hii ni ndefu (${totalDist} KM).${extraMsg}`,
      );
    } else {
      setExpenseBenchmarkMsg("");
    }
  }, [legs, historicalRanges]);

  // --- GOOGLE MAPS FETCH FUNCTION ---
  const handleFetchGoogleDistance = async () => {
    if (!startPoint || !endPoint) {
      alert(
        "Tafadhali jaza maeneo yote mawili (Starting & End Point) ili kupiga hesabu ya Google.",
      );
      return;
    }
    setFetchingGoogleDistance(true);
    try {
      const res = await fetch(
        `/api/distance?origin=${encodeURIComponent(startPoint)}&destination=${encodeURIComponent(endPoint)}&stopover=${encodeURIComponent(stopoverPoint)}`,
      );
      const data = await res.json();
      if (res.ok && data.distance_km) {
        setDistanceKm(data.distance_km.toString());
      } else {
        alert(
          data.error ||
            "Imeshindikana kupata umbali kutoka Google maps, jaza kwa mkono.",
        );
      }
    } catch (err) {
      console.error(err);
      alert(
        "Hitilafu ya mtandao imetokea wakati wa kuwasiliana na Google Maps.",
      );
    } finally {
      setFetchingGoogleDistance(false);
    }
  };

  const handleAddLeg = () => {
    if (!startPoint || !endPoint || !distanceKm) return;

    const currentRate = isLoaded ? dbLoadedRate : dbEmptyRate;

    const newLeg: RouteLeg = {
      start_point: startPoint,
      end_point: endPoint,
      stopover_point: stopoverPoint.trim() !== "" ? stopoverPoint : undefined,
      is_loaded: isLoaded,
      distance_km: parseFloat(distanceKm) || 0,
      fuel_price_per_liter: parseRawNumber(fuelPrice) || 3200,
      allocated_fuel_liters: parseFloat(allocatedFuel) || 0,
      applied_rate: currentRate,
    };

    setLegs([...legs, newLeg]);
    setStartPoint(endPoint);
    setEndPoint("");
    setStopoverPoint("");
    setDistanceKm("");
    setAllocatedFuel("");
  };

  const handleRemoveLeg = (idx: number) => {
    const updated = [...legs];
    updated.splice(idx, 1);
    setLegs(updated);
  };

  const handleAddExpense = () => {
    const rawAmt = parseRawNumber(expAmount);
    if (rawAmt <= 0) return;
    setExpenses([
      ...expenses,
      {
        category: expCategory,
        amount: rawAmt,
        description: expDesc,
      },
    ]);
    setExpAmount("");
    setExpDesc("");
  };

  const handleRemoveExpense = (idx: number) => {
    const updated = [...expenses];
    updated.splice(idx, 1);
    setExpenses(updated);
  };

  const calculateFinalMetrics = () => {
    let totalDistance = 0;
    let totalEstFuelLiters = 0;
    let totalAllocatedFuelLiters = 0;
    let totalFuelCost = 0;

    legs.forEach((leg) => {
      totalDistance += leg.distance_km;
      const estLiters = leg.distance_km * leg.applied_rate;
      totalEstFuelLiters += estLiters;

      const finalLitersForCost =
        leg.allocated_fuel_liters > 0 ? leg.allocated_fuel_liters : estLiters;
      totalAllocatedFuelLiters += leg.allocated_fuel_liters;
      totalFuelCost += finalLitersForCost * leg.fuel_price_per_liter;
    });

    const totalOpsExpenses = expenses.reduce((sum, exp) => sum + exp.amount, 0);
    const totalGharama = totalFuelCost + totalOpsExpenses;
    const netProfit = grossRevenue - totalGharama;
    const isProfitable = netProfit >= 900000;

    const fuelVarianceLiters =
      totalAllocatedFuelLiters > 0
        ? totalAllocatedFuelLiters - totalEstFuelLiters
        : 0;

    return {
      totalDistance,
      totalEstFuelLiters,
      totalAllocatedFuelLiters,
      totalFuelCost,
      totalOpsExpenses,
      totalGharama,
      netProfit,
      isProfitable,
      fuelVarianceLiters,
    };
  };

  const metrics = calculateFinalMetrics();

  const handleSaveTripAssessment = async () => {
    if (legs.length === 0) return;
    setIsSaving(true);
    try {
      const { error } = await supabase.from("trips_assessed").insert([
        {
          trip_type: tripType,
          gross_revenue: grossRevenue,
          total_distance: metrics.totalDistance,
          total_fuel_cost: metrics.totalFuelCost,
          total_ops_expenses: metrics.totalOpsExpenses,
          total_cost: metrics.totalGharama,
          net_profit: metrics.netProfit,
          is_profitable: metrics.isProfitable,
          legs_json: legs,
          expenses_json: expenses,
          created_at: new Date(),
        },
      ]);

      if (!error) {
        alert("🎉 Safari imehifadhiwa kikamilifu kwenye Database!");
        fetchHistoricalAnalytics();
        fetchSavedTripsList(); // Sasisha jedwali la chini mara moja baada ya ku-save
        // Safisha fomu
        setLegs([]);
        setExpenses([]);
        setRatePerTon("");
        setCurrentStep(1);
      } else {
        alert("Kuna tatizo limejitokeza wakati wa kuhifadhi: " + error.message);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  // Logic ya Pagination ya Jedwali la Historia
  const indexOfLastTrip = currentPage * tripsPerPage;
  const indexOfFirstTrip = indexOfLastTrip - tripsPerPage;
  const currentTrips = savedTrips.slice(indexOfFirstTrip, indexOfLastTrip);
  const totalPages = Math.ceil(savedTrips.length / tripsPerPage);

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 font-sans bg-slate-50 min-h-screen space-y-8">
      {/* HEADER STATUS */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Navigation className="w-5 h-5 text-indigo-600" /> Trip Assessment
            Workspace
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Mfumo uliounganishwa na Google Maps kwa hesabu sahihi za umbali.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl text-xs font-bold text-slate-600">
          <span
            className={`px-3 py-1.5 rounded-lg transition ${currentStep === 1 ? "bg-white text-indigo-600 shadow-sm" : ""}`}
          >
            1. Mapato
          </span>
          <ChevronRight className="w-3 h-3 text-slate-400" />
          <span
            className={`px-3 py-1.5 rounded-lg transition ${currentStep === 2 ? "bg-white text-indigo-600 shadow-sm" : ""}`}
          >
            2. Ruti & Mafuta
          </span>
          <ChevronRight className="w-3 h-3 text-slate-400" />
          <span
            className={`px-3 py-1.5 rounded-lg transition ${currentStep === 3 ? "bg-white text-indigo-600 shadow-sm" : ""}`}
          >
            3. Gharama & Ripoti
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-7 space-y-6">
          {/* STEP 1 */}
          {currentStep === 1 && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <span className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-widest bg-indigo-50 px-2.5 py-1 rounded-md">
                  Hatua ya 1
                </span>
                <h3 className="text-sm font-black text-slate-800 mt-2">
                  Kadiria Mapato ya Safari (Revenue Engine)
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600">
                    Bei kwa kila Tani (Rate per Ton)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">
                      TSh
                    </span>
                    <input
                      type="text"
                      placeholder="Mfano: 120,000"
                      value={ratePerTon}
                      onChange={(e) =>
                        setRatePerTon(formatWithCommas(e.target.value))
                      }
                      className="w-full border border-slate-200 rounded-xl py-2.5 pl-11 pr-4 text-sm font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-600">
                    Tani Gari Inazobeba (Tonnage Capacity)
                  </label>
                  <input
                    type="number"
                    placeholder="30"
                    value={tonnage}
                    onChange={(e) => setTonnage(e.target.value)}
                    className="w-full border border-slate-200 rounded-xl p-2.5 text-sm font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-100 rounded-xl flex justify-between items-center">
                <span className="text-xs font-bold text-slate-500">
                  Jumla ya Mapato (Gross Revenue):
                </span>
                <span className="text-lg font-black text-slate-900">
                  TSh {grossRevenue.toLocaleString()}
                </span>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setCurrentStep(2)}
                  disabled={grossRevenue <= 0}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 text-white text-xs font-black px-5 py-3 rounded-xl shadow-md transition flex items-center gap-1"
                >
                  Endelea Kwenye Ruti <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 2 */}
          {currentStep === 2 && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
              <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-widest bg-indigo-50 px-2.5 py-1 rounded-md">
                    Hatua ya 2
                  </span>
                  <h3 className="text-sm font-black text-slate-800 mt-2">
                    Sanifu Muundo wa Safari (Route Blueprint)
                  </h3>
                </div>

                <div className="flex bg-slate-100 p-1 rounded-xl text-[11px] font-bold">
                  <button
                    onClick={() => setTripType("one-way")}
                    className={`px-3 py-1.5 rounded-lg transition ${tripType === "one-way" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
                  >
                    One-Way
                  </button>
                  <button
                    onClick={() => setTripType("multi-leg")}
                    className={`px-3 py-1.5 rounded-lg transition ${tripType === "multi-leg" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}
                  >
                    Multi-Leg
                  </button>
                </div>
              </div>

              <div className="space-y-4 border border-slate-100 p-4 rounded-xl bg-slate-50/50">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">
                      Starting Point
                    </label>
                    <input
                      type="text"
                      placeholder="Dar es Salaam"
                      value={startPoint}
                      onChange={(e) => setStartPoint(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl p-2 text-xs bg-white text-slate-800 font-semibold focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-indigo-600 flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> Via (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="Mfano: Chalinze / Dodoma"
                      value={stopoverPoint}
                      onChange={(e) => setStopoverPoint(e.target.value)}
                      className="w-full border border-indigo-200 rounded-xl p-2 text-xs bg-indigo-50/30 text-slate-800 font-semibold focus:outline-none placeholder-indigo-300"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">
                      End Point
                    </label>
                    <input
                      type="text"
                      placeholder="Mbeya"
                      value={endPoint}
                      onChange={(e) => setEndPoint(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl p-2 text-xs bg-white text-slate-800 font-semibold focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">
                      Hali ya Lori
                    </label>
                    <select
                      value={isLoaded ? "true" : "false"}
                      onChange={(e) => setIsLoaded(e.target.value === "true")}
                      className="w-full border border-slate-200 rounded-xl p-2 text-xs bg-white text-slate-800 font-bold focus:outline-none"
                    >
                      <option value="true">
                        📦 Loaded ({dbLoadedRate} L/KM)
                      </option>
                      <option value="false">
                        🚚 Empty ({dbEmptyRate} L/KM)
                      </option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div className="space-y-1 relative">
                    <label className="text-[11px] font-bold text-slate-500">
                      Distance (KM)
                    </label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        placeholder="Google it..."
                        value={distanceKm}
                        onChange={(e) => setDistanceKm(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl p-2 text-xs bg-white text-slate-800 font-semibold focus:outline-none flex-1"
                      />
                      <button
                        type="button"
                        onClick={handleFetchGoogleDistance}
                        disabled={fetchingGoogleDistance}
                        className="bg-indigo-50 border border-indigo-200 p-2 rounded-xl text-indigo-600 hover:bg-indigo-100 transition flex items-center justify-center shrink-0 w-9 h-8"
                        title="Vuta umbali kutoka Google Maps"
                      >
                        {fetchingGoogleDistance ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CloudLightning className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">
                      Bei ya Mafuta (TSh)
                    </label>
                    <input
                      type="text"
                      value={fuelPrice}
                      onChange={(e) =>
                        setFuelPrice(formatWithCommas(e.target.value))
                      }
                      className="w-full border border-slate-200 rounded-xl p-2 text-xs bg-white text-slate-800 font-semibold focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-500">
                      Mafuta kwa Dereva (Liters)
                    </label>
                    <input
                      type="number"
                      placeholder="Weka ukiyajua..."
                      value={allocatedFuel}
                      onChange={(e) => setAllocatedFuel(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl p-2 text-xs bg-white text-slate-800 font-semibold focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    onClick={handleAddLeg}
                    disabled={!startPoint || !endPoint || !distanceKm}
                    className="bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-xl hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 shadow-sm flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Unganisha Node
                  </button>
                </div>
              </div>

              {/* ROUTE LIST */}
              <div className="space-y-2">
                {legs.map((lg, i) => {
                  const computedEstLiters = lg.distance_km * lg.applied_rate;
                  return (
                    <div
                      key={i}
                      className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between text-xs font-semibold text-slate-700 shadow-sm"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 font-bold text-slate-900">
                          <span>
                            Leg {i + 1}: {lg.start_point}
                          </span>
                          {lg.stopover_point && (
                            <span className="text-[10px] bg-indigo-50 border border-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded flex items-center gap-0.5 font-medium">
                              via {lg.stopover_point}
                            </span>
                          )}
                          <span>➔ {lg.end_point}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded font-black ${lg.is_loaded ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}
                          >
                            {lg.is_loaded ? "LOADED" : "EMPTY"} (
                            {lg.applied_rate} L/KM)
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 font-medium grid grid-cols-2 gap-x-4 gap-y-0.5 mt-1">
                          <span>
                            Umbali: <strong>{lg.distance_km} KM</strong>
                          </span>
                          <span>
                            Mfumo (Est):{" "}
                            <strong className="text-indigo-600">
                              {Math.round(computedEstLiters)} Lita
                            </strong>
                          </span>
                          {lg.allocated_fuel_liters > 0 && (
                            <span className="col-span-2 border-t border-dashed border-slate-100 pt-0.5 mt-0.5">
                              Uliyompa Dereva:{" "}
                              <strong className="text-amber-600">
                                {lg.allocated_fuel_liters} Lita
                              </strong>{" "}
                              (Tofauti:{" "}
                              <strong
                                className={
                                  lg.allocated_fuel_liters - computedEstLiters >
                                  0
                                    ? "text-rose-500"
                                    : "text-emerald-500"
                                }
                              >
                                {lg.allocated_fuel_liters - computedEstLiters >
                                0
                                  ? `+${Math.round(lg.allocated_fuel_liters - computedEstLiters)}`
                                  : Math.round(
                                      lg.allocated_fuel_liters -
                                        computedEstLiters,
                                    )}{" "}
                                L
                              </strong>
                              )
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        onClick={() => handleRemoveLeg(i)}
                        className="text-slate-300 hover:text-rose-600 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                <button
                  onClick={() => setCurrentStep(1)}
                  className="text-xs font-bold text-slate-500 flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" /> Rudi Nyuma
                </button>
                <button
                  onClick={() => setCurrentStep(3)}
                  disabled={legs.length === 0}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 text-white text-xs font-black px-5 py-3 rounded-xl shadow-md flex items-center gap-1"
                >
                  Endelea Kwenye Gharama <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* STEP 3 */}
          {currentStep === 3 && (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <span className="text-[10px] font-extrabold text-indigo-600 uppercase tracking-widest bg-indigo-50 px-2.5 py-1 rounded-md">
                  Hatua ya 3
                </span>
                <h3 className="text-sm font-black text-slate-800 mt-2">
                  Gharama za Barabarani
                </h3>
              </div>

              {expenseBenchmarkMsg && (
                <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl text-xs text-amber-800 font-medium flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>{expenseBenchmarkMsg}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">
                    Kundi la Gharama
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value as any)}
                    className="w-full border border-slate-200 rounded-xl p-2 text-xs bg-white text-slate-700 font-bold focus:outline-none"
                  >
                    <option value="Road Tolls">Road Tolls</option>
                    <option value="Allowances">Driver Allowances</option>
                    <option value="Border Expenses">Border Expenses</option>
                    <option value="Others">Gharama Zinginezo</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">
                    Kiasi (TSh)
                  </label>
                  <input
                    type="text"
                    placeholder="Mfano: 500,000"
                    value={expAmount}
                    onChange={(e) =>
                      setExpAmount(formatWithCommas(e.target.value))
                    }
                    className="w-full border border-slate-200 rounded-xl p-2 text-xs text-slate-800 font-semibold focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-600">
                    Maelezo fupi
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Maelezo..."
                      value={expDesc}
                      onChange={(e) => setExpDesc(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl p-2 text-xs text-slate-800 font-semibold focus:outline-none flex-1"
                    />
                    <button
                      onClick={handleAddExpense}
                      className="bg-slate-900 text-white font-bold text-xs px-3 rounded-xl"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                {expenses.map((ex, idx) => (
                  <div
                    key={idx}
                    className="p-3 bg-white border border-slate-200 rounded-xl flex justify-between text-xs font-semibold shadow-sm"
                  >
                    <span>
                      • <strong>[{ex.category}]</strong> {ex.description}
                    </span>
                    <div className="flex items-center gap-3">
                      <span className="text-rose-600 font-black">
                        - TSh {ex.amount.toLocaleString()}
                      </span>
                      <button
                        onClick={() => handleRemoveExpense(idx)}
                        className="text-slate-300 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-between items-center pt-4 border-t border-slate-100">
                <button
                  onClick={() => setCurrentStep(2)}
                  className="text-xs font-bold text-slate-500 flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" /> Rudi Kwenye Ruti
                </button>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-8">
          <div className="bg-slate-900 text-white rounded-3xl p-6 shadow-xl border border-slate-800 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
                <Calculator className="w-4 h-4 text-indigo-400" /> Profitability
                Gate Engine
              </h3>
            </div>

            {legs.length > 0 && (
              <div
                className={`p-4 rounded-2xl border transition flex items-start gap-3 ${metrics.isProfitable ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-300" : "bg-rose-500/10 border-rose-500/20 text-rose-300"}`}
              >
                <div className="text-xs font-medium">
                  <strong className="block font-black uppercase text-[11px] tracking-wider">
                    {metrics.isProfitable ? "VALID ROUTE" : "INVALID TRIP"}
                  </strong>
                  {metrics.isProfitable
                    ? "Safari imepita kigezo cha chini cha faida (Laki 9)."
                    : "Chini ya kiwango cha chini! Omba Surcharge au achana nayo."}
                </div>
              </div>
            )}

            {legs.length > 0 && (
              <div className="bg-slate-800/40 p-4 rounded-2xl border border-slate-800/80 space-y-2.5 text-xs">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5 text-indigo-400" /> Fuel
                  Reconciliation Balance
                </p>
                <div className="flex justify-between">
                  <span className="text-slate-400">Mfumo (Estimated):</span>
                  <span className="font-bold text-slate-200">
                    {Math.round(metrics.totalEstFuelLiters)} Lita
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Dereva (Allocated):</span>
                  <span className="font-bold text-amber-400">
                    {metrics.totalAllocatedFuelLiters > 0
                      ? `${metrics.totalAllocatedFuelLiters} Lita`
                      : "Bado haijajazwa"}
                  </span>
                </div>
                {metrics.totalAllocatedFuelLiters > 0 && (
                  <div className="flex justify-between border-t border-slate-800/60 pt-2 text-[11px]">
                    <span className="text-slate-400">
                      Tofauti ya Mafuta (Variance):
                    </span>
                    <span
                      className={`font-black ${metrics.fuelVarianceLiters > 0 ? "text-rose-400" : "text-emerald-400"}`}
                    >
                      {metrics.fuelVarianceLiters > 0
                        ? `+${Math.round(metrics.fuelVarianceLiters)}`
                        : Math.round(metrics.fuelVarianceLiters)}{" "}
                      Lita
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                Net Profit Summary
              </p>
              <div className="text-3xl font-black tracking-tight text-white">
                TSh {metrics.netProfit.toLocaleString()}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-slate-800/60 pt-4">
              <div className="bg-slate-800/30 p-3 rounded-xl border border-slate-800/50">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                  Mapato
                </span>
                <span className="text-xs font-black text-emerald-400">
                  TSh {grossRevenue.toLocaleString()}
                </span>
              </div>
              <div className="bg-slate-800/30 p-3 rounded-xl border border-slate-800/50">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                  Gharama
                </span>
                <span className="text-xs font-black text-rose-400">
                  TSh {metrics.totalGharama.toLocaleString()}
                </span>
              </div>
            </div>

            {legs.length > 0 && (
              <button
                onClick={handleSaveTripAssessment}
                disabled={isSaving}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-800 text-white font-black text-xs py-3 rounded-xl shadow-lg flex items-center justify-center gap-2 transition"
              >
                <Save className="w-4 h-4" />
                {isSaving ? "Inahifadhi Safari..." : "Hifadhi Safari Hii DB"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ANALYTICS PANEL */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-center space-x-2 border-b border-slate-100 pb-3">
          <BarChart3 className="w-5 h-5 text-indigo-600" />
          <div>
            <h3 className="text-sm font-black text-slate-900">
              Historical Fleet Intelligence (Trip Rankings)
            </h3>
            <p className="text-xs text-slate-500">
              Ulinganisho wa ruti kwa makundi ya kilomita kulingana na safari
              ulizohifadhi.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {historicalRanges.map((r, i) => {
            const validProfits = historicalRanges.map((x) =>
              x.count > 0 ? x.avgProfit : 0,
            );
            const isHighestProfit =
              validProfits.length > 0 &&
              Math.max(...validProfits) === r.avgProfit &&
              r.count > 0;
            return (
              <div
                key={i}
                className={`p-4 rounded-xl border transition ${isHighestProfit ? "bg-emerald-50/60 border-emerald-200 ring-2 ring-emerald-500/20" : "bg-slate-50/50 border-slate-200"}`}
              >
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-black text-slate-800 tracking-tight">
                    {r.range}
                  </span>
                  {isHighestProfit && (
                    <span className="text-[8px] font-black bg-emerald-600 text-white px-1.5 py-0.5 rounded uppercase tracking-wider">
                      Most Profitable
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] text-slate-500">
                    Safari Zilizofanyika:{" "}
                    <strong className="text-slate-700">{r.count}</strong>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Wastani wa Gharama:{" "}
                    <strong className="text-rose-600">
                      TSh {Math.round(r.avgCost).toLocaleString()}
                    </strong>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Wastani wa Faida:{" "}
                    <strong className="text-emerald-600">
                      TSh {Math.round(r.avgProfit).toLocaleString()}
                    </strong>
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ==================== FEATURE MPYA: HISTORY TABLE & PAGINATION ==================== */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-600" /> Assessed Trips
            History Log
          </h3>
          <p className="text-xs text-slate-500">
            Orodha kamili ya safari zote mlizozifanyia tathmini. Bonyeza ili
            kuona mchanganuo wa mafuta na gharama zake.
          </p>
        </div>

        {loadingTrips ? (
          <div className="text-center py-6 text-xs text-slate-400 font-bold uppercase tracking-wider flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-indigo-600" /> Inavuta
            kumbukumbu...
          </div>
        ) : savedTrips.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400 font-semibold">
            Hakuna safari zilizohifadhiwa bado kwenye database yako.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-black uppercase tracking-wider border-b border-slate-100">
                    <th className="p-4">Tarehe</th>
                    <th className="p-4">Aina</th>
                    <th className="p-4">Jumla Umbali</th>
                    <th className="p-4">Mapato</th>
                    <th className="p-4">Gharama Kuu</th>
                    <th className="p-4">Faida Safi</th>
                    <th className="p-4 text-center">Mchanganuo</th>
                  </tr>
                </thead>
                <tbody className="font-semibold text-slate-700 divide-y divide-slate-50">
                  {currentTrips.map((trip) => (
                    <tr
                      key={trip.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="p-4 text-slate-500">
                        {new Date(trip.created_at).toLocaleDateString("en-GB")}
                      </td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${trip.trip_type === "multi-leg" ? "bg-purple-50 text-purple-700" : "bg-blue-50 text-blue-700"}`}
                        >
                          {trip.trip_type}
                        </span>
                      </td>
                      <td className="p-4 font-bold text-slate-900">
                        {trip.total_distance} KM
                      </td>
                      <td className="p-4 text-emerald-600">
                        TSh {trip.gross_revenue?.toLocaleString()}
                      </td>
                      <td className="p-4 text-rose-500">
                        TSh {trip.total_cost?.toLocaleString()}
                      </td>
                      <td className="p-4">
                        <span
                          className={`font-black ${trip.net_profit >= 900000 ? "text-emerald-600" : "text-rose-600"}`}
                        >
                          TSh {trip.net_profit?.toLocaleString()}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        <button
                          onClick={() => setSelectedTrip(trip)}
                          className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-[10px] uppercase tracking-wide px-3 py-1.5 rounded-lg inline-flex items-center gap-1 shadow-sm transition"
                        >
                          <Eye className="w-3 h-3" /> Fungua
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* BUTTONS ZA PAGINATION */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-xs text-slate-500 font-medium">
                  Ukurasa <strong>{currentPage}</strong> kati ya{" "}
                  <strong>{totalPages}</strong>
                </span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() =>
                      setCurrentPage((p) => Math.min(p + 1, totalPages))
                    }
                    disabled={currentPage === totalPages}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-white transition"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ==================== FEATURE MPYA: PREMIUM DETAILS MODAL ==================== */}
      {selectedTrip && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 text-slate-100 border border-slate-800 w-full max-w-2xl rounded-3xl p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-slate-800 [&::-webkit-scrollbar-thumb]:rounded-full">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-400">
                  Assessed Trip Breakdown
                </span>
                <h4 className="text-sm font-black text-white mt-0.5">
                  Mchanganuo Kamili wa Safari (ID: #
                  {selectedTrip.id.toString().slice(-4)})
                </h4>
              </div>
              <button
                onClick={() => setSelectedTrip(null)}
                className="text-slate-400 hover:text-white p-1 rounded-xl bg-slate-800/50 hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Top Cards (Revenue / Cost / Profit Summary) */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-slate-800/40 border border-slate-800 p-3 rounded-2xl">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                  Mapato Kuu
                </span>
                <span className="text-xs font-black text-emerald-400">
                  TSh {selectedTrip.gross_revenue?.toLocaleString()}
                </span>
              </div>
              <div className="bg-slate-800/40 border border-slate-800 p-3 rounded-2xl">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                  Gharama Zote
                </span>
                <span className="text-xs font-black text-rose-400">
                  TSh {selectedTrip.total_cost?.toLocaleString()}
                </span>
              </div>
              <div className="bg-slate-800/40 border border-slate-800 p-3 rounded-2xl">
                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                  Faida Safi
                </span>
                <span
                  className={`text-xs font-black ${selectedTrip.net_profit >= 900000 ? "text-emerald-400" : "text-rose-400"}`}
                >
                  TSh {selectedTrip.net_profit?.toLocaleString()}
                </span>
              </div>
            </div>

            {/* 1. KILOMETER PER LEG SECTION */}
            <div className="space-y-2">
              <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Navigation className="w-3.5 h-3.5 text-indigo-400" />{" "}
                Mchanganuo wa Umbali kwa Node (Legs)
              </h5>
              <div className="space-y-1.5">
                {Array.isArray(selectedTrip.legs_json) &&
                  selectedTrip.legs_json.map((lg: any, idx: number) => (
                    <div
                      key={idx}
                      className="bg-slate-950/40 border border-slate-800 p-3 rounded-xl flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-white flex flex-wrap items-center gap-1">
                          <span>
                            Leg {idx + 1}: {lg.start_point}
                          </span>
                          {lg.stopover_point && (
                            <span className="text-[9px] bg-indigo-950/60 border border-indigo-900 text-indigo-400 px-1 py-0.5 rounded">
                              via {lg.stopover_point}
                            </span>
                          )}
                          <span>➔ {lg.end_point}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 font-medium">
                          Hali ya gari:{" "}
                          <strong
                            className={
                              lg.is_loaded
                                ? "text-emerald-400"
                                : "text-amber-400"
                            }
                          >
                            {lg.is_loaded ? "LOADED" : "EMPTY"}
                          </strong>{" "}
                          ({lg.applied_rate} L/KM)
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="font-black text-white block">
                          {lg.distance_km} KM
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
              <div className="flex justify-between items-center px-3 text-[11px] font-bold text-slate-400">
                <span>Jumla Kuu ya Umbali:</span>
                <span className="text-white font-black">
                  {selectedTrip.total_distance} KM
                </span>
              </div>
            </div>

            {/* 2. FUEL RECONCILIATION & VARIANCE */}
            <div className="bg-slate-950/40 border border-slate-800 p-4 rounded-2xl space-y-3 text-xs">
              <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1 border-b border-slate-800 pb-1.5">
                <Fuel className="w-3.5 h-3.5 text-indigo-400" /> Ulinganisho na
                Tofauti ya Mafuta (Fuel Reconciliation)
              </h5>

              {(() => {
                let systemFuel = 0;
                let givenFuel = 0;
                if (Array.isArray(selectedTrip.legs_json)) {
                  selectedTrip.legs_json.forEach((l: any) => {
                    systemFuel += l.distance_km * l.applied_rate;
                    givenFuel += l.allocated_fuel_liters || 0;
                  });
                }
                const diffFuel = givenFuel > 0 ? givenFuel - systemFuel : 0;

                return (
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-slate-400">
                        Mafuta ya Mfumo (Estimated):
                      </span>
                      <span className="font-bold text-white">
                        {Math.round(systemFuel)} Lita
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">
                        Mafuta tuliyompa Dereva (Allocated):
                      </span>
                      <span className="font-bold text-amber-400">
                        {givenFuel > 0
                          ? `${givenFuel} Lita`
                          : "Hayakujazwa kwenye fomu"}
                      </span>
                    </div>
                    {givenFuel > 0 && (
                      <div className="flex justify-between border-t border-slate-800/80 pt-2 text-[11px] font-bold">
                        <span className="text-slate-400">
                          Tofauti Kuu ya Mafuta (Variance):
                        </span>
                        <span
                          className={`font-black ${diffFuel > 0 ? "text-rose-400" : "text-emerald-400"}`}
                        >
                          {diffFuel > 0
                            ? `+${Math.round(diffFuel)}`
                            : Math.round(diffFuel)}{" "}
                          Lita
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-[11px] text-slate-400 border-t border-slate-800/40 pt-1.5">
                      <span>Gharama ya Jumla ya Mafuta:</span>
                      <span className="text-white font-black">
                        TSh {selectedTrip.total_fuel_cost?.toLocaleString()}
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* 3. TRIP EXPENSES BREAKDOWN */}
            <div className="space-y-2">
              <h5 className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-indigo-400" />{" "}
                Mchanganuo wa Gharama za Njiani
              </h5>
              <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
                {Array.isArray(selectedTrip.expenses_json) &&
                selectedTrip.expenses_json.length > 0 ? (
                  selectedTrip.expenses_json.map((ex: any, idx: number) => (
                    <div
                      key={idx}
                      className="bg-slate-950/30 border border-slate-800/60 p-2.5 rounded-xl flex justify-between items-center text-xs"
                    >
                      <span className="text-slate-300">
                        •{" "}
                        <strong className="text-indigo-400">
                          [{ex.category}]
                        </strong>{" "}
                        {ex.description || "Haina maelezo"}
                      </span>
                      <span className="text-rose-400 font-bold">
                        - TSh {ex.amount?.toLocaleString()}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-2 text-[11px] text-slate-500 font-medium">
                    Hakuna gharama za ziada za njiani zilizorekodiwa kwenye
                    safari hii.
                  </div>
                )}
              </div>
              <div className="flex justify-between items-center px-3 text-[11px] font-bold text-slate-400 border-t border-slate-800 pt-2">
                <span>Jumla Ndogo ya Gharama za Njiani:</span>
                <span className="text-white font-black">
                  TSh {selectedTrip.total_ops_expenses?.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Footer Alert System Status */}
            <div className="flex justify-end pt-2 border-t border-slate-800">
              <button
                onClick={() => setSelectedTrip(null)}
                className="bg-slate-800 hover:bg-slate-750 text-white font-black text-xs px-5 py-2.5 rounded-xl transition shadow-sm"
              >
                Funga Muonekano
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
