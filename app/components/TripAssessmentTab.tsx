"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import {
  MapPin,
  TrendingUp,
  DollarSign,
  Layers,
  Plus,
  Trash2,
  Save,
  Compass,
  AlertCircle,
  Award,
} from "lucide-react";

interface LocalExpense {
  category: "Border" | "Allowance" | "Fines" | "Operations" | "Emergency";
  amount: number;
  description: string;
}

interface LocalLeg {
  start_point: string;
  end_point: string;
  is_loaded: boolean;
  distance_km: number;
  est_consumption_rate: number; // Mfano: 2.2 L/KM au 3.5 KM/L
  actual_fuel_liters: number;
  fuel_cost_per_liter: number;
  gross_revenue: number; // Mapato ya Leg hii maalum
  expenses: LocalExpense[];
}

interface AssessmentSummary {
  name: string;
  totalDistance: number;
  totalEstFuel: number;
  totalActualFuel: number;
  totalExpenses: number;
  totalRevenue: number;
  destinationProfit: number;
  homeReturnProfit: number;
  overallLPerKm: number;
}

export default function TripAssessmentTab() {
  const [assessmentName, setAssessmentName] = useState("");
  const [legs, setLegs] = useState<LocalLeg[]>([]);
  const [savedAssessments, setSavedAssessments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // States za kuongeza Leg Mpya kwenye Form
  const [startPoint, setStartPoint] = useState("");
  const [endPoint, setEndPoint] = useState("");
  const [isLoaded, setIsLoaded] = useState(true);
  const [distanceKm, setDistanceKm] = useState("");
  const [fuelPrice, setFuelPrice] = useState("3200"); // Default Bongo fuel price estimate
  const [legRevenue, setLegRevenue] = useState("");
  const [actualFuel, setActualFuel] = useState("");

  // Target consumption defaults (kama settings za kuanzia kwenye simulation)
  // 2.2 KM per Liter kwa gari yenye mzigo (Loaded) na 3.5 KM per Liter kwa tupu (Empty)
  const DEFAULT_LOADED_RATE = 2.2;
  const DEFAULT_EMPTY_RATE = 3.5;

  // States za Expense ya muda ya Leg inayoundwa
  const [expCategory, setExpCategory] =
    useState<LocalExpense["category"]>("Allowance");
  const [expAmount, setExpAmount] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [currentLegExpenses, setCurrentLegExpenses] = useState<LocalExpense[]>(
    [],
  );

  useEffect(() => {
    fetchSavedAssessments();
  }, []);

  const fetchSavedAssessments = async () => {
    try {
      const { data, error } = await supabase
        .from("trip_assessments")
        .select("*")
        .order("home_return_profit", { ascending: false }); // Rank kwa faida ya kurudi Yard ya kwanza

      if (error) throw error;
      setSavedAssessments(data || []);
    } catch (err: any) {
      console.error("Error fetching assessments:", err.message);
    }
  };

  const handleAddExpenseToLeg = () => {
    if (!expAmount || parseFloat(expAmount) <= 0) return;
    const newExp: LocalExpense = {
      category: expCategory,
      amount: parseFloat(expAmount),
      description: expDesc,
    };
    setCurrentLegExpenses([...currentLegExpenses, newExp]);
    setExpAmount("");
    setExpDesc("");
  };

  const handleAddLeg = () => {
    if (!startPoint || !endPoint || !distanceKm) {
      alert("Tafadhali jaza Vituo vya Safari na Umbali wa Kilomita (KM)!");
      return;
    }

    // Kuchagua rate kulingana na mzigo
    const rate = isLoaded ? DEFAULT_LOADED_RATE : DEFAULT_EMPTY_RATE;

    const newLeg: LocalLeg = {
      start_point: startPoint,
      end_point: endPoint,
      is_loaded: isLoaded,
      distance_km: parseFloat(distanceKm),
      est_consumption_rate: rate,
      actual_fuel_liters: parseFloat(actualFuel) || 0,
      fuel_cost_per_liter: parseFloat(fuelPrice) || 0,
      gross_revenue: parseFloat(legRevenue) || 0,
      expenses: currentLegExpenses,
    };

    setLegs([...legs, newLeg]);

    // Kusafisha form ya leg tayari kwa leg inayofuata (Multi-leg simulation)
    setStartPoint(endPoint); // Inarahisisha: mwisho wa leg iliyopita ndio mwanzo wa inayofuata
    setEndPoint("");
    setDistanceKm("");
    setLegRevenue("");
    setActualFuel("");
    setCurrentLegExpenses([]);
  };

  const handleRemoveLeg = (index: number) => {
    const temp = [...legs];
    temp.splice(index, 1);
    setLegs(temp);
  };

  // 🧮 LIVE CALCULATOR ENGINE (Moyo wa simulation yote)
  const calculateLiveSummary = (): AssessmentSummary => {
    let totalDistance = 0;
    let totalEstFuel = 0;
    let totalActualFuel = 0;
    let totalExpenses = 0;
    let totalRevenue = 0;
    let destinationProfit = 0;

    legs.forEach((leg, index) => {
      totalDistance += leg.distance_km;

      // Est Liters = Kilomita / Rate (KM/L)
      const estLiters = leg.distance_km / leg.est_consumption_rate;
      totalEstFuel += estLiters;

      const fuelCost = estLiters * leg.fuel_cost_per_liter;
      const legOpsExpenses = leg.expenses.reduce((s, e) => s + e.amount, 0);

      totalActualFuel +=
        leg.actual_fuel_liters > 0 ? leg.actual_fuel_liters : estLiters;
      totalExpenses += fuelCost + legOpsExpenses;
      totalRevenue += leg.gross_revenue;

      // Destination Profit ni faida ya leg zote za kwenda mpaka gari linafika kwenye mzigo mkuu (Mf. Leg ya kwanza loaded)
      if (index === 0 || leg.gross_revenue > 0) {
        destinationProfit += leg.gross_revenue - (fuelCost + legOpsExpenses);
      }
    });

    const homeReturnProfit = totalRevenue - totalExpenses;

    // Kupiga hesabu ya Lita kwa Kilomita (L/KM) kama ulivyoomba
    const overallLPerKm =
      totalDistance > 0 ? totalActualFuel / totalDistance : 0;

    return {
      name: assessmentName,
      totalDistance,
      totalEstFuel,
      totalActualFuel,
      totalExpenses,
      totalRevenue,
      destinationProfit,
      homeReturnProfit,
      overallLPerKm,
    };
  };

  const summary = calculateLiveSummary();

  const handleSaveAssessment = async () => {
    if (!assessmentName) {
      alert(
        "Tafadhali weka Jina la Assessment kwanza! Mf. Singida-Tanga-Mwanza Roundtrip",
      );
      return;
    }
    if (legs.length === 0) {
      alert("Huwezi kusave assessment tupu bila kuongeza angalau Leg moja!");
      return;
    }

    setLoading(true);
    try {
      // 1. Save Kichwa cha Mzigo
      const { data: mainData, error: mainError } = await supabase
        .from("trip_assessments")
        .insert([
          {
            assessment_name: assessmentName,
            total_distance_km: summary.totalDistance,
            total_est_fuel_liters: summary.totalEstFuel,
            total_actual_fuel_liters: summary.totalActualFuel,
            total_expenses_cost: summary.totalExpenses,
            total_gross_revenue: summary.totalRevenue,
            destination_profit: summary.destinationProfit,
            home_return_profit: summary.homeReturnProfit,
            overall_l_per_km: summary.overallLPerKm,
          },
        ])
        .select()
        .single();

      if (mainError) throw mainError;

      // 2. Loop na uingize kila Leg pamoja na expenses zake
      for (let i = 0; i < legs.length; i++) {
        const leg = legs[i];
        const { data: insertedLeg, error: legError } = await supabase
          .from("assessment_legs")
          .insert([
            {
              assessment_id: mainData.id,
              leg_order: i + 1,
              start_point: leg.start_point,
              end_point: leg.end_point,
              is_loaded: leg.is_loaded,
              distance_km: leg.distance_km,
              est_consumption_rate: leg.est_consumption_rate,
              est_fuel_liters: leg.distance_km / leg.est_consumption_rate,
              actual_fuel_liters: leg.actual_fuel_liters,
              fuel_cost_per_liter: leg.fuel_cost_per_liter,
            },
          ])
          .select()
          .single();

        if (legError) throw legError;

        if (leg.expenses.length > 0) {
          const expsToInsert = leg.expenses.map((e) => ({
            leg_id: insertedLeg.id,
            category: e.category,
            amount: e.amount,
            description: e.description,
          }));
          const { error: expError } = await supabase
            .from("assessment_expenses")
            .insert(expsToInsert);
          if (expError) throw expError;
        }
      }

      alert(
        "Trip Assessment imehifadhiwa salama kwenye Intelligence Ledger yetu!",
      );
      setAssessmentName("");
      setLegs([]);
      fetchSavedAssessments();
    } catch (err: any) {
      alert(`Imeshindwa kuhifadhi assessment: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 font-sans">
      {/* TITLE */}
      <div>
        <h2 className="text-xl font-extrabold text-slate-800 tracking-wide flex items-center gap-2">
          <Compass className="w-5 h-5 text-indigo-600" /> Simulated Route
          Intelligence Engine
        </h2>
        <p className="text-slate-500 text-xs">
          Panga na fanya tathmini ya faida ya safari (Multi-Leg Simulation)
          kabla ya kuruhusu lori kuondoka Yard.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFTSIDE PANEL: SIMULATOR & INPUT FORM */}
        <div className="lg:col-span-2 space-y-6">
          {/* ASSESSMENT NAME BLOCK */}
          <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm space-y-3">
            <label className="block text-xs font-black text-gray-700 uppercase tracking-wide">
              Jina la Simulation / Njia
            </label>
            <input
              type="text"
              placeholder="Mfano: Singida - Tanga empty, kisha Mwanza loaded (Roundtrip)"
              value={assessmentName}
              onChange={(e) => setAssessmentName(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2.5 text-xs text-slate-700 font-bold focus:ring-1 focus:ring-indigo-500 focus:outline-none"
            />
          </div>

          {/* ADD LEG BOX */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm space-y-4">
            <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5 border-b pb-2">
              <Layers className="w-4 h-4 text-indigo-600" /> Ongeza Hatua ya
              Safari (Add Trip Leg)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                  Mwanzo (Start Node)
                </label>
                <input
                  type="text"
                  placeholder="Mfano: Singida"
                  value={startPoint}
                  onChange={(e) => setStartPoint(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs text-slate-700 font-medium"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                  Mwisho (End Node)
                </label>
                <input
                  type="text"
                  placeholder="Mfano: Tanga"
                  value={endPoint}
                  onChange={(e) => setEndPoint(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs text-slate-700 font-medium"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                  Hali ya Lori (Status)
                </label>
                <select
                  value={isLoaded ? "true" : "false"}
                  onChange={(e) => setIsLoaded(e.target.value === "true")}
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs text-slate-700 font-medium bg-white"
                >
                  <option value="true">Loaded (Ina Mzigo) - 2.2 KM/L</option>
                  <option value="false">Empty (Tupu) - 3.5 KM/L</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                  Umbali (KM) *Google Maps
                </label>
                <input
                  type="number"
                  placeholder="Mfano: 480"
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs text-slate-700 font-medium"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                  Bei ya Mafuta / Lita (TSh)
                </label>
                <input
                  type="number"
                  value={fuelPrice}
                  onChange={(e) => setFuelPrice(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs text-slate-700 font-medium"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                  Actual Fuel Liters (Optional)
                </label>
                <input
                  type="number"
                  placeholder="Lita Halisi zitakazomwagwa"
                  value={actualFuel}
                  onChange={(e) => setActualFuel(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs text-slate-700 font-medium"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">
                  Mapato ya Leg hii (Revenue)
                </label>
                <input
                  type="number"
                  placeholder="TSh (Weka 0 kama haina mzigo)"
                  value={legRevenue}
                  onChange={(e) => setLegRevenue(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2 text-xs text-slate-700 font-medium"
                />
              </div>
            </div>

            {/* EXPENSES FOR THIS SPECIFIC LEG SECTION */}
            <div className="bg-slate-50 p-4 rounded-xl border border-gray-200 space-y-3">
              <p className="text-[10px] font-black text-slate-600 uppercase tracking-wide flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-amber-600" /> Gharama za
                Njiani kwa Leg Hii Pekee:
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as any)}
                  className="border border-gray-300 rounded-lg p-2 text-xs bg-white text-slate-700 font-medium"
                >
                  <option value="Allowance">Driver Allowance (Posho)</option>
                  <option value="Border">Border & Custom Clearance</option>
                  <option value="Fines">Fines & Traffic Stops</option>
                  <option value="Operations">
                    Operations (Ropes, Boosters, Gates)
                  </option>
                  <option value="Emergency">Emergency Buffer</option>
                </select>

                <input
                  type="number"
                  placeholder="Kiasi cha Fedha (TSh)"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  className="border border-gray-300 rounded-lg p-2 text-xs bg-white text-slate-700 font-medium"
                />

                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Maelezo mafupi ya matumizi"
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    className="border border-gray-300 rounded-lg p-2 text-xs bg-white text-slate-700 font-medium flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleAddExpenseToLeg}
                    className="bg-slate-800 hover:bg-slate-700 text-white px-3 rounded-lg text-xs font-bold transition flex items-center justify-center shadow"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Orodha ya muda ya expenses zilizoongezwa kwenye leg ya sasa */}
              {currentLegExpenses.length > 0 && (
                <div className="bg-white border rounded-lg text-[11px] divide-y divide-gray-100 font-medium text-slate-700">
                  {currentLegExpenses.map((ex, i) => (
                    <div key={i} className="p-2 flex justify-between">
                      <span>
                        •{" "}
                        <strong className="text-slate-900">
                          [{ex.category}]
                        </strong>{" "}
                        {ex.description}
                      </span>
                      <span className="text-rose-600 font-bold">
                        TSh {ex.amount.toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAddLeg}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-4 py-2 rounded-lg transition shadow flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Ingiza Hatua Hii Kwenye Njia
              </button>
            </div>
          </div>

          {/* SIMULATION VISUAL TIMELINE PATH */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-black text-slate-400 uppercase tracking-wider">
              Ramani na Mfululizo wa Hatua za Safari Zilizosajiliwa (Leg Nodes):
            </h4>
            {legs.length === 0 ? (
              <div className="bg-white p-8 text-center rounded-xl border border-gray-200 text-slate-400 text-xs font-medium">
                Njia iko tupu bado. Jaza fomu ya juu ili kuunda mfululizo wa
                multi-leg routes.
              </div>
            ) : (
              <div className="space-y-3">
                {legs.map((leg, index) => (
                  <div
                    key={index}
                    className="bg-white border border-gray-200 p-4 rounded-xl shadow-sm flex items-center justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2 text-xs font-bold text-slate-800">
                        <MapPin className="w-3.5 h-3.5 text-indigo-600" />
                        <span>
                          Leg #{index + 1}: {leg.start_point} ➔ {leg.end_point}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            leg.is_loaded
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}
                        >
                          {leg.is_loaded ? "LOADED" : "EMPTY"}
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-slate-500 pl-5.5">
                        Umbali: <strong>{leg.distance_km} KM</strong> | Bei ya
                        Mafuta: TSh {leg.fuel_cost_per_liter}/L
                        {leg.gross_revenue > 0 &&
                          ` | Mapato ya Mzigo: TSh ${leg.gross_revenue.toLocaleString()}`}
                      </p>
                      {leg.expenses.length > 0 && (
                        <p className="text-[10px] font-bold text-slate-400 pl-5.5 uppercase">
                          Gharama za Ziada: {leg.expenses.length} zimeingizwa
                          (TSh{" "}
                          {leg.expenses
                            .reduce((s, e) => s + e.amount, 0)
                            .toLocaleString()}
                          )
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveLeg(index)}
                      className="text-gray-400 hover:text-rose-600 p-1 rounded-lg transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={handleSaveAssessment}
                    disabled={loading}
                    className="bg-slate-900 hover:bg-slate-800 disabled:bg-slate-700 text-white font-black text-xs px-6 py-2.5 rounded-lg shadow transition flex items-center gap-2"
                  >
                    <Save className="w-4 h-4" />{" "}
                    {loading
                      ? "Inahifadhi..."
                      : "Hifadhi Simulation For Later Use"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHTSIDE PANEL: INSTANT MATH LIVE DASHBOARD */}
        <div className="space-y-6">
          <div className="bg-slate-900 text-white p-6 rounded-2xl shadow-xl border border-slate-800 space-y-6 sticky top-6">
            <h3 className="text-xs font-black uppercase tracking-widest text-indigo-400 border-b border-slate-800 pb-2 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" /> Instant Simulation Outputs
            </h3>

            {/* MAIN PROFIT METRIC 1 */}
            <div className="space-y-1">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Home-Return Net Profit (Mpaka Yard)
              </p>
              <p
                className={`text-2xl font-black tracking-tight ${summary.homeReturnProfit >= 0 ? "text-emerald-400" : "text-rose-500"}`}
              >
                TSh {summary.homeReturnProfit.toLocaleString()}
              </p>
              <div className="text-[10px] text-slate-400 font-medium">
                Faida inayobaki baada ya kuhesabu gharama zote za kurudi Yard
                tupu au na mzigo.
              </div>
            </div>

            {/* METRIC 2 */}
            <div className="space-y-1 border-t border-slate-800 pt-3">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Destination Profit (Kufika Tu Kwenye Mzigo)
              </p>
              <p className="text-lg font-extrabold text-indigo-300">
                TSh {summary.destinationProfit.toLocaleString()}
              </p>
            </div>

            {/* OTHER SUMMARY ITEMS */}
            <div className="space-y-2.5 text-xs border-t border-slate-800 pt-4 font-medium text-slate-300">
              <div className="flex justify-between">
                <span className="text-slate-500">Jumla ya Umbali:</span>
                <span className="font-bold text-white">
                  {summary.totalDistance} KM
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Makadirio ya Mafuta (Est):
                </span>
                <span className="font-bold text-white">
                  {Math.round(summary.totalEstFuel).toLocaleString()} Lita
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Wastani wa Mfumo (L/KM):</span>
                <span className="font-bold text-amber-400">
                  {summary.overallLPerKm.toFixed(3)} L/KM
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Jumla ya Mapato (Revenue):
                </span>
                <span className="font-bold text-emerald-400">
                  TSh {summary.totalRevenue.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">
                  Jumla ya Gharama (Expenses):
                </span>
                <span className="font-bold text-rose-400">
                  TSh {summary.totalExpenses.toLocaleString()}
                </span>
              </div>
            </div>

            {summary.homeReturnProfit < 0 && legs.length > 0 && (
              <div className="bg-rose-950/40 border border-rose-800/60 p-3 rounded-xl flex items-start gap-2 text-[11px] text-rose-300 font-medium">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>
                  Tahadhari: Gharama zimezidi mapato! Safari hii itazalisha
                  hasara mpaka gari linarudi Yard. Tafuta mzigo wa kurudi nao au
                  omba freight rate kubwa zaidi!
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 🏆 JEDWALI LA RANKS: ROUTE RANKING MATRIX */}
      <div className="space-y-3 border-t pt-6">
        <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider flex items-center gap-1">
          <Award className="w-4 h-4 text-amber-500" /> Route Profitability
          Ranking Matrix (Ubao wa Ushindi)
        </h3>

        {savedAssessments.length === 0 ? (
          <div className="bg-white p-8 text-center rounded-xl border border-gray-200 font-medium text-slate-400 text-xs">
            Hakuna templates zilizosaviwa kwenye database bado ili kupiga
            ranking matrix.
          </div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden text-xs font-medium text-slate-700">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-gray-200 text-[10px] font-black uppercase text-slate-500 tracking-wider">
                  <th className="p-3 text-center w-12">Rank</th>
                  <th className="p-3">Jina la Route / Mfululizo</th>
                  <th className="p-3 text-right">Jumla ya KM</th>
                  <th className="p-3 text-right">Gharama</th>
                  <th className="p-3 text-right">Wastani L/KM</th>
                  <th className="p-3 text-right">Faida (Kufika Mzigo)</th>
                  <th className="p-3 text-right bg-indigo-50/50 text-indigo-900 font-black">
                    Faida Mpaka Yard
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {savedAssessments.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/70 transition-colors"
                  >
                    <td className="p-3 text-center font-black text-slate-400">
                      {idx === 0
                        ? "🥇 1"
                        : idx === 1
                          ? "🥈 2"
                          : idx === 2
                            ? "🥉 3"
                            : idx + 1}
                    </td>
                    <td className="p-3 font-bold text-slate-900">
                      {item.assessment_name}
                    </td>
                    <td className="p-3 text-right">
                      {item.total_distance_km.toLocaleString()} KM
                    </td>
                    <td className="p-3 text-right text-rose-600">
                      TSh {item.total_expenses_cost.toLocaleString()}
                    </td>
                    <td className="p-3 text-right font-mono text-amber-600 font-bold">
                      {parseFloat(item.overall_l_per_km).toFixed(3)}
                    </td>
                    <td className="p-3 text-right text-indigo-600">
                      TSh {item.destination_profit.toLocaleString()}
                    </td>
                    <td className="p-3 text-right bg-indigo-50/30 font-black text-emerald-600">
                      TSh {item.home_return_profit.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
