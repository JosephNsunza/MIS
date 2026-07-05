"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import {
  BarChart3,
  TrendingDown,
  Milestone,
  Percent,
  Fuel,
  AlertTriangle,
  Calendar,
  Truck,
  LineChart as LineIcon,
  Coins,
  UserCheck,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  LineChart,
  Line,
} from "recharts";

interface Trip {
  id: number;
  trip_date: string;
  trip_legs: any[];
  trip_expenses: any[];
}

interface AnalyticsMetrics {
  totalRevenue: number;
  totalActualFuelCost: number;
  totalExpectedFuelCost: number;
  totalFuelLeakageCost: number;
  totalLeakageLiters: number;
  wastedDistanceKM: number;
  netProfit: number;
  leakageVsRevenue: number;
  leakageVsActualFuel: number;
  leakageVsNetProfit: number;
  averageCPK: number;
  breakevenRatio: number;
}

const COLORS = [
  "#3b82f6",
  "#f59e0b",
  "#ef4444",
  "#10b981",
  "#8b5cf6",
  "#ec4899",
];

export default function AnalyticsTab() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [selectedTripId, setSelectedTripId] = useState<string>("all");

  const [expensePieData, setExpensePieData] = useState<any[]>([]);
  const [truckChartData, setTruckChartData] = useState<any[]>([]);
  const [driverChartData, setDriverChartData] = useState<any[]>([]);

  const [cpkTrendData, setCpkTrendData] = useState<any[]>([]);
  const [driverLedgerData, setDriverLedgerData] = useState<any[]>([]);

  // States za Pagination kwa ajili ya Driver Ledger
  const [currentPage, setCurrentPage] = useState(1);
  const rowsPerPage = 5;

  const [metrics, setMetrics] = useState<AnalyticsMetrics>({
    totalRevenue: 0,
    totalActualFuelCost: 0,
    totalExpectedFuelCost: 0,
    totalFuelLeakageCost: 0,
    totalLeakageLiters: 0,
    wastedDistanceKM: 0,
    netProfit: 0,
    leakageVsRevenue: 0,
    leakageVsActualFuel: 0,
    leakageVsNetProfit: 0,
    averageCPK: 0,
    breakevenRatio: 0,
  });

  useEffect(() => {
    fetchAnalyticsData();
  }, []);

  useEffect(() => {
    if (trips.length > 0) {
      calculateAdvancedAnalytics(trips);
    }
  }, [fromDate, toDate, selectedTripId, trips]);

  const fetchAnalyticsData = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase.from("trips").select(`
        id,
        trip_date,
        trip_legs(*),
        trip_expenses(*)
      `);

      if (error) throw error;

      if (data) {
        const sortedData = [...data].sort(
          (a, b) =>
            new Date(a.trip_date).getTime() - new Date(b.trip_date).getTime(),
        );
        setTrips(sortedData);
        calculateAdvancedAnalytics(sortedData);
      }
    } catch (err: any) {
      console.error("❌ Kushindwa kuvuta data ya Analytics:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const calculateAdvancedAnalytics = (allTrips: Trip[]) => {
    // Rudisha kurasa kwenye ya kwanza kila vichujio vinapobadilika
    setCurrentPage(1);

    let filteredTrips = [...allTrips];
    if (fromDate)
      filteredTrips = filteredTrips.filter(
        (trip) => trip.trip_date >= fromDate,
      );
    if (toDate)
      filteredTrips = filteredTrips.filter((trip) => trip.trip_date <= toDate);

    if (selectedTripId !== "all") {
      filteredTrips = filteredTrips.filter(
        (trip) => trip.id.toString() === selectedTripId,
      );
    }

    let revenue = 0;
    let actualFuelCost = 0;
    let expectedFuelCost = 0;
    let otherExpenses = 0;
    let globalDistanceKM = 0;

    let expenseCategories: { [key: string]: number } = {};

    filteredTrips.forEach((trip) => {
      const legs = trip.trip_legs || [];
      legs.forEach((leg: any) => {
        revenue += Number(leg.revenue || 0);

        const calcLiters = Number(leg.calculated_fuel_liters || 0);
        const actualLiters = Number(leg.actual_fuel_liters || 0);
        const distanceKM = Number(leg.distance_km || 0);
        globalDistanceKM += distanceKM;

        const legActualCost = Number(leg.calculated_fuel_cost || 0);
        actualFuelCost += legActualCost;

        const avgPrice =
          actualLiters > 0
            ? legActualCost / actualLiters
            : Number(leg.base_fuel_price || 2800);
        expectedFuelCost += calcLiters * avgPrice;
      });

      const expenses = trip.trip_expenses || [];
      expenses.forEach((exp: any) => {
        const amount = Number(exp.amount || 0);
        otherExpenses += amount;
        const cat = exp.category || "Others";
        expenseCategories[cat] = (expenseCategories[cat] || 0) + amount;
      });
    });

    const net = revenue - (actualFuelCost + otherExpenses);
    const calculatedTotalExpenses = actualFuelCost + otherExpenses;

    const pieData = [
      { name: "Actual Fuel Spent", value: actualFuelCost },
      ...Object.keys(expenseCategories).map((cat) => ({
        name: cat,
        value: expenseCategories[cat],
      })),
    ].filter((item) => item.value > 0);
    setExpensePieData(pieData);

    const truckMap: {
      [key: string]: { name: string; revenue: number; profit: number };
    } = {};

    const localCpkTrend: any[] = [];
    const localDriverLedger: any[] = [];

    let accumulatedFuelLeakageCost = 0;
    let accumulatedLeakageLiters = 0;
    let accumulatedWastedDistanceKM = 0;

    filteredTrips.forEach((trip) => {
      const originalIndex = allTrips.findIndex((t) => t.id === trip.id);
      const tripDisplayCode = `TR${String(originalIndex + 1).padStart(4, "0")}`;
      const key = trip.id.toString();

      if (!truckMap[key]) {
        truckMap[key] = { name: tripDisplayCode, revenue: 0, profit: 0 };
      }

      let tripRevenue = 0;
      let tripFuelCost = 0;
      let tripOtherExpenses = 0;
      let tripDistanceKM = 0;

      let tripExpectedLiters = 0;
      let tripActualLiters = 0;
      let tripBasePrice = 2800;

      const legs = trip.trip_legs || [];
      legs.forEach((leg: any) => {
        tripRevenue += Number(leg.revenue || 0);
        tripFuelCost += Number(leg.calculated_fuel_cost || 0);
        tripDistanceKM += Number(leg.distance_km || 0);

        tripExpectedLiters += Number(leg.calculated_fuel_liters || 0);
        tripActualLiters += Number(leg.actual_fuel_liters || 0);
        if (Number(leg.base_fuel_price || 0) > 0) {
          tripBasePrice = Number(leg.base_fuel_price);
        }
      });

      const expenses = trip.trip_expenses || [];
      expenses.forEach((exp: any) => {
        tripOtherExpenses += Number(exp.amount || 0);
      });

      const totalTripCost = tripFuelCost + tripOtherExpenses;
      const tripNetProfit = tripRevenue - totalTripCost;

      truckMap[key].revenue = tripRevenue;
      truckMap[key].profit = tripNetProfit;

      localCpkTrend.push({
        name: tripDisplayCode,
        cpk:
          tripDistanceKM > 0 ? Math.round(totalTripCost / tripDistanceKM) : 0,
        distance: tripDistanceKM,
        expenses: totalTripCost,
        tripProfit: tripNetProfit,
      });

      const leakageLiters =
        tripActualLiters > tripExpectedLiters
          ? tripActualLiters - tripExpectedLiters
          : 0;
      const leakageLossCost =
        leakageLiters *
        (tripActualLiters > 0
          ? tripFuelCost / tripActualLiters
          : tripBasePrice);

      if (leakageLiters > 0) {
        accumulatedFuelLeakageCost += leakageLossCost;
        accumulatedLeakageLiters += leakageLiters;

        const vehicleEfficiency =
          tripExpectedLiters > 0 ? tripDistanceKM / tripExpectedLiters : 0;
        accumulatedWastedDistanceKM += leakageLiters * vehicleEfficiency;
      }

      localDriverLedger.push({
        tripCode: tripDisplayCode,
        date: trip.trip_date,
        distance: tripDistanceKM,
        expectedLiters: Math.round(tripExpectedLiters),
        actualLiters: Math.round(tripActualLiters),
        leakageLiters: Math.round(leakageLiters),
        leakageCost: Math.round(leakageLossCost),
        litersPerKm:
          tripDistanceKM > 0
            ? (tripActualLiters / tripDistanceKM).toFixed(2)
            : "0.00",
        profit: tripNetProfit,
      });
    });

    setMetrics({
      totalRevenue: revenue,
      totalActualFuelCost: actualFuelCost,
      totalExpectedFuelCost: expectedFuelCost,
      totalFuelLeakageCost: accumulatedFuelLeakageCost,
      totalLeakageLiters: accumulatedLeakageLiters,
      wastedDistanceKM: accumulatedWastedDistanceKM,
      netProfit: net,
      leakageVsRevenue:
        revenue > 0 ? (accumulatedFuelLeakageCost / revenue) * 100 : 0,
      leakageVsActualFuel:
        actualFuelCost > 0
          ? (accumulatedFuelLeakageCost / actualFuelCost) * 100
          : 0,
      leakageVsNetProfit:
        net > 0 ? (accumulatedFuelLeakageCost / net) * 100 : 0,
      averageCPK:
        globalDistanceKM > 0 ? calculatedTotalExpenses / globalDistanceKM : 0,
      breakevenRatio:
        revenue > 0 ? (calculatedTotalExpenses / revenue) * 100 : 0,
    });

    const sortedChartData = Object.values(truckMap).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    setTruckChartData(sortedChartData);
    setCpkTrendData(localCpkTrend.sort((a, b) => a.name.localeCompare(b.name)));
    setDriverLedgerData(
      localDriverLedger.sort((a, b) => a.tripCode.localeCompare(b.tripCode)),
    );

    const tripLeakageMap: {
      [key: string]: { name: string; leakageLiters: number };
    } = {};

    filteredTrips.forEach((trip) => {
      const originalIndex = allTrips.findIndex((t) => t.id === trip.id);
      const tripDisplayCode = `TR${String(originalIndex + 1).padStart(4, "0")}`;
      const key = trip.id.toString();

      if (!tripLeakageMap[key]) {
        tripLeakageMap[key] = { name: tripDisplayCode, leakageLiters: 0 };
      }

      const legs = trip.trip_legs || [];
      legs.forEach((leg: any) => {
        const calcLiters = Number(leg.calculated_fuel_liters || 0);
        const actualLiters = Number(leg.actual_fuel_liters || 0);
        if (actualLiters > 0 && actualLiters > calcLiters) {
          tripLeakageMap[key].leakageLiters += actualLiters - calcLiters;
        }
      });
    });

    const sortedLeakageData = Object.values(tripLeakageMap).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    setDriverChartData(sortedLeakageData);
  };

  // Mantiki ya Kupata data ya Ukurasa husika wa Jedwali (Pagination Logic)
  const totalPages = Math.ceil(driverLedgerData.length / rowsPerPage);
  const indexOfLastRow = currentPage * rowsPerPage;
  const indexOfFirstRow = indexOfLastRow - rowsPerPage;
  const currentLedgerRows = driverLedgerData.slice(
    indexOfFirstRow,
    indexOfLastRow,
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-slate-500 text-xs font-semibold animate-pulse tracking-wider">
          Inachambua hesabu za ndani kabisa... Tafadhali subiri kidogo kiongozi.
        </p>
      </div>
    );
  }

  const renderCustomizedLabel = ({
    cx,
    cy,
    midAngle,
    innerRadius,
    outerRadius,
    percent,
  }: any) => {
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const RADIAN = Math.PI / 180;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);

    return percent > 0.05 ? (
      <text
        x={x}
        y={y}
        fill="white"
        textAnchor="middle"
        dominantBaseline="central"
        className="text-[10px] font-bold"
      >
        {`${(percent * 100).toFixed(0)}%`}
      </text>
    ) : null;
  };

  const customTooltipStyle = {
    contentStyle: {
      backgroundColor: "rgba(15, 23, 42, 0.95)",
      border: "none",
      borderRadius: "8px",
      padding: "6px 10px",
      boxShadow: "0 4px 6px -1px rgb(0 0 0 / 0.1)",
    },
    itemStyle: {
      fontSize: "11px",
      fontWeight: "600",
      color: "#f8fafc",
      padding: "2px 0",
    },
    labelStyle: {
      fontSize: "11px",
      fontWeight: "800",
      color: "#94a3b8",
      marginBottom: "2px",
    },
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-fadeIn">
      {/* TITLE BAR */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 p-6 rounded-2xl border border-slate-700 shadow-md text-white">
        <div className="flex items-center space-x-3">
          <BarChart3 className="w-6 h-6 text-rose-400" />
          <div>
            <h2 className="text-lg font-black tracking-wide">
              Advanced Leakage & Efficiency Analytics
            </h2>
            <p className="text-slate-400 text-xs mt-0.5">
              Uchambuzi wa kina wa ubadhirifu wa mafuta, asilimia za hasara na
              umbali uliopotea barabarani.
            </p>
          </div>
        </div>
      </div>

      {/* DYNAMIC CONTROL PANEL FOR FILTERS */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
        <div>
          <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 tracking-wider flex items-center gap-1">
            <Calendar className="w-3 h-3" /> Kuanzia (From Date)
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full border border-gray-200 bg-slate-50 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-700"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 tracking-wider flex items-center gap-1">
            <Calendar className="w-3 h-3" /> Mpaka (To Date)
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full border border-gray-200 bg-slate-50 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-700"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 tracking-wider flex items-center gap-1">
            Chuja kwa Safari Maalum
          </label>
          <select
            value={selectedTripId}
            onChange={(e) => setSelectedTripId(e.target.value)}
            className="w-full border border-gray-200 bg-slate-50 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-semibold text-slate-700"
          >
            <option value="all">Safari Zote Zilizochujwa</option>
            {trips.map((t, idx) => (
              <option key={t.id} value={t.id}>
                TR{String(idx + 1).padStart(4, "0")} ({t.trip_date})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* MAIN IMPACT CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-xl border border-rose-100 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <div className="absolute right-0 top-0 bg-rose-50 p-4 rounded-bl-3xl text-rose-500">
            <TrendingDown className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Gharama ya Ubadhirifu (Financial Loss)
            </p>
            <h3 className="text-2xl font-black text-rose-600 mt-2">
              TSh {metrics.totalFuelLeakageCost.toLocaleString()}
            </h3>
            <p className="text-slate-500 text-xs mt-1 font-medium">
              Sawa na lita{" "}
              <span className="font-bold text-slate-700">
                {Math.round(metrics.totalLeakageLiters).toLocaleString()} L
              </span>{" "}
              zilizoungua nje ya bajeti.
            </p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-amber-100 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <div className="absolute right-0 top-0 bg-amber-50 p-4 rounded-bl-3xl text-amber-500">
            <Milestone className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Umbali Uliopotea (Wasted Distance)
            </p>
            <h3 className="text-2xl font-black text-amber-600 mt-2">
              {Math.round(metrics.wastedDistanceKM).toLocaleString()} KM
            </h3>
            <p className="text-slate-500 text-xs mt-1 font-medium">
              Magari yako yangeenda umbali huu wa ziada kama kusingekuwa na
              leakage!
            </p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <div className="absolute right-0 top-0 bg-slate-50 p-4 rounded-bl-3xl text-slate-500">
            <Percent className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Ushubiri Kwenye Faida (Profit Eater)
            </p>
            <h3 className="text-2xl font-black text-slate-800 mt-2">
              {metrics.leakageVsNetProfit.toFixed(1)}%
            </h3>
            <p className="text-slate-500 text-xs mt-1 font-medium">
              Ya faida yako yote safi imemezwa na ubadhirifu huu wa mafuta.
            </p>
          </div>
        </div>
      </div>

      {/* PREMIUM INSIGHT CARDS: CPK & BREAKEVEN */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-indigo-100 shadow-sm flex items-center justify-between relative">
          <div className="absolute right-0 top-0 bg-indigo-50 p-4 rounded-bl-3xl text-indigo-500 pointer-events-none">
            <Coins className="w-5 h-5" />
          </div>
          <div className="w-full pr-12 relative">
            <div className="flex items-center gap-1.5 group cursor-help relative inline-flex">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Wastani wa Cost Per Kilometer (CPK)
              </p>

              <div className="relative">
                <span className="text-indigo-500 hover:text-indigo-600 transition-colors">
                  <svg
                    className="w-3.5 h-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="16" x2="12" y2="12"></line>
                    <line x1="12" y1="8" x2="12.01" y2="8"></line>
                  </svg>
                </span>

                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-64 bg-slate-900 text-white p-3 rounded-lg text-[10px] font-medium leading-relaxed shadow-xl hidden group-hover:block z-50 pointer-events-none animate-fadeIn">
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 border-4 border-transparent border-b-slate-900"></div>
                  <span className="font-bold text-indigo-400 block mb-1">
                    Mchanganuo wa CPK:
                  </span>
                  Hii ni gharama ya jumla ya uendeshaji (ikihusisha Mafuta +
                  Posho + Vibali na matumizi mengine yote ya safari) kwa kila
                  kilometa 1 inayotembelewa na gari. Lengo ni kuona namba hii
                  ikipungua au kubaki thabiti iti kuongeza faida.
                </div>
              </div>
            </div>

            <h3 className="text-2xl font-black text-indigo-600 mt-1">
              TSh {Math.round(metrics.averageCPK).toLocaleString()}
              <span className="text-xs font-bold text-indigo-400 ml-1.5 uppercase tracking-wide">
                / KM
              </span>
            </h3>
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-emerald-100 shadow-sm flex items-center justify-between relative">
          <div className="absolute right-0 top-0 bg-emerald-50 p-4 rounded-bl-3xl text-emerald-500 pointer-events-none">
            <Percent className="w-5 h-5" />
          </div>
          <div className="w-full pr-12 relative">
            <div className="flex items-center gap-1.5 group cursor-help relative inline-flex">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Operating Expense Ratio (Breakeven State)
              </p>

              <div className="relative">
                <span className="text-indigo-500 hover:text-indigo-600 transition-colors">
                  <svg
                    className="w-3.5 h-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="16" x2="12" y2="12"></line>
                    <line x1="12" y1="8" x2="12.01" y2="8"></line>
                  </svg>
                </span>

                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-64 bg-slate-900 text-white p-3 rounded-lg text-[10px] font-medium leading-relaxed shadow-xl hidden group-hover:block z-50 pointer-events-none animate-fadeIn">
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 border-4 border-transparent border-b-slate-900"></div>
                  <span className="font-bold text-emerald-400 block mb-1">
                    Hii asilimia inamaanisha nini:
                  </span>
                  Inaonyesha ni kiasi gani cha mapato ya safari kinachomezwa na
                  gharama za uendeshaji (Mafuta + Matumizi mengine). Mfano,
                  katika kila TSh 100 inayoingia, TSh{" "}
                  {metrics.breakevenRatio.toFixed(0)} inaenda kwenye gharama na
                  inayobaki ndio faida yako halisi. Lengo ni isifike au kuvuka
                  100%.
                </div>
              </div>
            </div>

            <h3 className="text-xl font-black text-emerald-600 mt-1">
              {metrics.breakevenRatio.toFixed(1)}%
            </h3>

            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-1.5 overflow-hidden">
              <div
                className="bg-emerald-500 h-full rounded-full"
                style={{ width: `${Math.min(metrics.breakevenRatio, 100)}%` }}
              ></div>
            </div>

            <p className="text-slate-500 text-[10px] mt-1 font-bold">
              {metrics.breakevenRatio < 100
                ? "✓ Biashara ipo kwenye ukanda wa Faida"
                : "⚠️ Gharama zimezidi Mapato"}
            </p>
          </div>
        </div>
      </div>

      {/* PERCENTAGE METRICS BREAKDOWN WITH INLINE EXPLANATIONS */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-6 tracking-wide flex items-center gap-2">
          <Fuel className="w-4 h-4 text-emerald-500" />
          Mnyambuliko wa Hasara Kwenye Vipimo Vyote (Loss Ratios)
        </h3>
        <div className="space-y-6">
          {/* FUEL COST RATIO */}
          <div>
            <div className="flex justify-between items-center text-xs mb-2">
              <span className="font-semibold text-slate-600">
                Leakage dhidi ya Gharama Zoke za Mafuta (Fuel Cost Ratio)
              </span>
              <span className="font-black text-rose-600">
                {metrics.leakageVsActualFuel.toFixed(1)}%
              </span>
            </div>
            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-rose-500 h-full rounded-full"
                style={{
                  width: `${Math.min(metrics.leakageVsActualFuel, 100)}%`,
                }}
              ></div>
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5 font-medium leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-gray-100">
              <span className="font-bold text-rose-600">Inamaanisha nini:</span>{" "}
              Inaonyesha asilimia ya pesa za mafuta zilizopotea kwenye
              ubadhirifu badala ya kazi ya gari. Mfano: Katika kila TSh
              1,000,000 za mafuta, kiasi hiki kinapotea hewani kabla safari
              kuisha.
            </p>
          </div>

          {/* REVENUE LEAK RATIO */}
          <div>
            <div className="flex justify-between items-center text-xs mb-2">
              <span className="font-semibold text-slate-600">
                Leakage dhidi ya Mapato Ghafi (Revenue Leak Ratio)
              </span>
              <span className="font-black text-amber-500">
                {metrics.leakageVsRevenue.toFixed(1)}%
              </span>
            </div>
            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-amber-500 h-full rounded-full"
                style={{ width: `${Math.min(metrics.leakageVsRevenue, 100)}%` }}
              ></div>
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5 font-medium leading-relaxed bg-slate-50 p-2.5 rounded-lg border border-gray-100">
              <span className="font-bold text-amber-600">
                Inamaanisha nini:
              </span>{" "}
              Inaonyesha ni kiasi gani cha fedha zilizotolewa na mteja (*Gross
              Revenue*) ambacho kimekatwa papo hapo na ubadhirifu wa mafuta
              kabla hakijafika kama faida.
            </p>
          </div>
        </div>
      </div>

      {/* CPK TREND EFFICIENCY CHART */}
      <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <LineIcon className="w-4 h-4 text-indigo-500" /> Trip CPK Efficiency
          Trend
        </h3>
        <p className="text-[10px] text-slate-400 mb-4">
          Grafu ya mwenendo wa gharama kwa kila kilometa (CPK Trend Line). Lengo
          ni kuona mstari ukishuka au kubaki stable.
        </p>
        <div className="h-64 w-full">
          {cpkTrendData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={cpkTrendData}
                margin={{ top: 10, right: 20, left: 40, bottom: 25 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                <XAxis
                  dataKey="name"
                  tick={{ fill: "#64748b", fontSize: 10, fontWeight: "bold" }}
                  angle={-45}
                  textAnchor="end"
                  height={50}
                />
                <YAxis
                  tick={{ fill: "#64748b", fontSize: 10 }}
                  tickFormatter={(v) => `TSh ${Number(v).toLocaleString()}`} //  Imerekebishwa na kuwekewa toLocaleString ili namba zisomeke vizuri kama 100,000
                />
                <Tooltip
                  contentStyle={customTooltipStyle.contentStyle}
                  itemStyle={customTooltipStyle.itemStyle}
                  labelStyle={customTooltipStyle.labelStyle}
                  formatter={(value: any) =>
                    `TSh ${value.toLocaleString()} / KM`
                  }
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line
                  type="monotone"
                  dataKey="cpk"
                  name="Gharama kwa KM (CPK)"
                  stroke="#6366f1"
                  strokeWidth={3}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center">
              <p className="text-slate-400 text-xs font-medium">
                Hakuna data ya kutosha ya CPK
              </p>
            </div>
          )}
        </div>
      </div>

      {/* EXPENSES & PROFIT TRENDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CHART 1: TRIP EXPENSES TREND */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <LineIcon className="w-4 h-4 text-rose-500" /> Trip Expenses Trend
          </h3>
          <p className="text-[10px] text-slate-400 mb-4">
            Mstari wa mabadiliko ya gharama zote (Expenses) kwa kila safari
            iliyofanyika.
          </p>
          <div className="h-64 w-full">
            {cpkTrendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={cpkTrendData}
                  margin={{ top: 10, right: 20, left: 60, bottom: 25 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#64748b", fontSize: 10, fontWeight: "bold" }}
                    angle={-45}
                    textAnchor="end"
                    height={50}
                  />
                  <YAxis
                    tick={{ fill: "#64748b", fontSize: 10 }}
                    tickFormatter={(v) => `TSh ${Number(v).toLocaleString()}`} // ✅ Imerekebishwa na ipo salama
                  />
                  <Tooltip
                    contentStyle={customTooltipStyle.contentStyle}
                    itemStyle={customTooltipStyle.itemStyle}
                    labelStyle={customTooltipStyle.labelStyle}
                    formatter={(value: any) => `TSh ${value.toLocaleString()}`}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line
                    type="monotone"
                    dataKey="expenses"
                    name="Gharama za Safari (Expenses)"
                    stroke="#ef4444"
                    strokeWidth={3}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center">
                <p className="text-slate-400 text-xs font-medium">
                  Hakuna data ya kutosha kuonyesha trend ya gharama
                </p>
              </div>
            )}
          </div>
        </div>

        {/* CHART 2: TRIP PROFITABILITY TREND */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <LineIcon className="w-4 h-4 text-emerald-500" /> Trip Profitability
            Trend
          </h3>
          <p className="text-[10px] text-slate-400 mb-4">
            Mstari wa mabadiliko ya faida halisi (Net Profit) kwa kila safari
            iliyofanyika.
          </p>
          <div className="h-64 w-full">
            {cpkTrendData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={cpkTrendData}
                  margin={{ top: 10, right: 20, left: 60, bottom: 25 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#64748b", fontSize: 10, fontWeight: "bold" }}
                    angle={-45}
                    textAnchor="end"
                    height={50}
                  />
                  <YAxis
                    tick={{ fill: "#64748b", fontSize: 10 }}
                    tickFormatter={(v) => `TSh ${v.toLocaleString()}`}
                  />
                  <Tooltip
                    contentStyle={customTooltipStyle.contentStyle}
                    itemStyle={customTooltipStyle.itemStyle}
                    labelStyle={customTooltipStyle.labelStyle}
                    formatter={(value: any) => `TSh ${value.toLocaleString()}`}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line
                    type="monotone"
                    dataKey="tripProfit"
                    name="Faida Halisi (Net Profit)"
                    stroke="#10b981"
                    strokeWidth={3}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center">
                <p className="text-slate-400 text-xs font-medium">
                  Hakuna data ya kutosha kuonyesha trend ya faida
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CHARTS SECTIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm lg:col-span-1 block">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Fuel className="w-4 h-4 text-blue-500" /> Expense Distribution
          </h3>
          <p className="text-[10px] text-slate-400 mb-3">
            Mchanganuo wa asilimia ya kila aina ya gharama.
          </p>

          <div className="h-60 w-full relative">
            {expensePieData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expensePieData}
                    cx="50%"
                    cy="48%"
                    innerRadius={50}
                    outerRadius={75}
                    paddingAngle={3}
                    dataKey="value"
                    labelLine={false}
                    label={renderCustomizedLabel}
                  >
                    {expensePieData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={COLORS[index % COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={customTooltipStyle.contentStyle}
                    itemStyle={customTooltipStyle.itemStyle}
                    labelStyle={customTooltipStyle.labelStyle}
                    formatter={(value: any) => `TSh ${value.toLocaleString()}`}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center">
                <p className="text-slate-400 text-xs font-medium">
                  Hakuna data ya matumizi
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2 pt-3 border-t border-gray-100 max-h-24 overflow-y-auto">
            {expensePieData.map((item, index) => (
              <div
                key={item.name}
                className="flex items-center space-x-1.5 text-[10px] text-slate-600 font-semibold"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: COLORS[index % COLORS.length] }}
                ></span>
                <span className="truncate">{item.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* TRUCK COMPARISON CHART */}
        <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm lg:col-span-2 block">
          <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Truck className="w-4 h-4 text-emerald-500" /> Trip Comparison:
            Revenue vs Net Profit
          </h3>
          <p className="text-[10px] text-slate-400 mb-3">
            Ulinganishi wa mapato ghafi na faida halisi kwa kila namba ya
            safari.
          </p>

          <div className="h-64 w-full">
            {truckChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={truckChartData}
                  barGap={4}
                  barCategoryGap="15%"
                  margin={{ top: 10, right: 10, left: 60, bottom: 25 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#f1f5f9"
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: "#64748b", fontSize: 10, fontWeight: "bold" }}
                    angle={-45}
                    textAnchor="end"
                    height={50}
                  />
                  <YAxis
                    tick={{ fill: "#64748b", fontSize: 10 }}
                    tickFormatter={(v) => `TSh ${v.toLocaleString()}`}
                  />
                  <Tooltip
                    contentStyle={customTooltipStyle.contentStyle}
                    itemStyle={customTooltipStyle.itemStyle}
                    labelStyle={customTooltipStyle.labelStyle}
                    formatter={(value: any) => `TSh ${value.toLocaleString()}`}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 5 }} />
                  <Bar
                    dataKey="revenue"
                    name="Mapato (Revenue)"
                    fill="#10b981"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="profit"
                    name="Faida Halisi (Net Profit)"
                    fill="#3b82f6"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center">
                <p className="text-slate-400 text-xs">
                  Hakuna data ya kulinganisha.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TRIP LEAKAGE LEADERBOARD (DYNAMIC HEIGHT) */}
      <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4 text-amber-500" /> Trip Leakage
          Leaderboard (Total Wasted Liters)
        </h3>
        <div
          style={{ height: `${Math.max(260, driverChartData.length * 40)}px` }}
          className="w-full transition-all duration-300 overflow-y-auto"
        >
          {driverChartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={driverChartData}
                layout="vertical"
                margin={{ top: 5, right: 20, left: 40, bottom: 5 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                  stroke="#f1f5f9"
                />
                <XAxis
                  type="number"
                  tick={{ fill: "#64748b", fontSize: 10 }}
                  unit=" L"
                />
                <YAxis
                  dataKey="name"
                  type="category"
                  tick={{ fill: "#64748b", fontSize: 10, fontWeight: "bold" }}
                  width={60}
                />
                <Tooltip
                  contentStyle={customTooltipStyle.contentStyle}
                  itemStyle={customTooltipStyle.itemStyle}
                  labelStyle={customTooltipStyle.labelStyle}
                  formatter={(value: any) => `${Math.round(value)} L`}
                />
                <Bar
                  dataKey="leakageLiters"
                  name="Lita Zilizopotea"
                  fill="#f59e0b"
                  radius={[0, 4, 4, 0]}
                  barSize={16}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center">
              <p className="text-slate-400 text-xs">
                Hakuna leakage ya mafuta kwenye mchujo huu.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ENRICHED FUEL RECONCILIATION & DRIVER PERFORMANCE LEDGER WITH PAGINATION */}
      <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-sm">
        <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <UserCheck className="w-4 h-4 text-emerald-500" /> Fuel Reconciliation
          & Driver Performance Ledger
        </h3>
        <p className="text-[10px] text-slate-400 mb-4">
          Ulinganisho wa kina wa Lita za ofisi (Expected) dhidi ya Lita
          alizoweka dereva (Actual), tofauti zake (Leakage), na wastani wa
          matumizi halisi kwa kilometa.
        </p>
        <div className="overflow-x-auto border border-gray-100 rounded-xl max-h-96 overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-slate-50 z-10 shadow-sm">
              <tr className="border-b border-gray-100 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="p-3 bg-slate-50">Safari</th>
                <th className="p-3 bg-slate-50">Jumla ya KM</th>
                <th className="p-3 bg-slate-50">Lita Tarajiwa (Expected)</th>
                <th className="p-3 bg-slate-50">Lita Alizopewa (Actual)</th>
                <th className="p-3 bg-slate-50">Tofauti (Leakage)</th>
                <th className="p-3 bg-slate-50">Hasara (Loss Cost)</th>
                <th className="p-3 bg-slate-50">Ufanisi (Actual L/KM)</th>
                <th className="p-3 bg-slate-50 text-right">Faida Halisi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-xs font-semibold text-slate-600">
              {currentLedgerRows.map((row) => {
                const hasLeakage = row.leakageLiters > 0;
                const highConsumption = parseFloat(row.litersPerKm) > 0.45;
                return (
                  <tr
                    key={row.tripCode}
                    className={`hover:bg-slate-50/50 transition-colors ${hasLeakage ? "bg-rose-50/20" : ""}`}
                  >
                    <td className="p-3 font-bold text-indigo-600">
                      {row.tripCode}
                    </td>
                    <td className="p-3 font-normal text-slate-500">
                      {row.distance.toLocaleString()} KM
                    </td>
                    <td className="p-3 text-slate-600 font-medium">
                      {row.expectedLiters} L
                    </td>
                    <td className="p-3 text-slate-800 font-bold">
                      {row.actualLiters} L
                    </td>
                    <td className="p-3">
                      <span
                        className={`font-bold ${hasLeakage ? "text-rose-600" : "text-emerald-600"}`}
                      >
                        {hasLeakage ? `+${row.leakageLiters} L` : "0 L"}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={
                          hasLeakage
                            ? "text-rose-600 font-bold"
                            : "text-slate-400 font-normal"
                        }
                      >
                        {hasLeakage
                          ? `TSh ${row.leakageCost.toLocaleString()}`
                          : "-"}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          highConsumption
                            ? "bg-rose-50 text-rose-600"
                            : "bg-emerald-50 text-emerald-600"
                        }`}
                      >
                        {row.litersPerKm} L/KM
                      </span>
                    </td>
                    <td
                      className={`p-3 text-right font-bold ${row.profit >= 0 ? "text-emerald-600" : "text-rose-600"}`}
                    >
                      TSh {row.profit.toLocaleString()}
                    </td>
                  </tr>
                );
              })}
              {driverLedgerData.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="p-4 text-center text-slate-400 text-xs"
                  >
                    Hakuna takwimu za ulinganishi zilizopatikana.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* CONTROLS ZA PAGINATION */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 px-1 py-2 bg-slate-50 rounded-xl border border-gray-100">
            <span className="text-[11px] text-slate-500 font-medium pl-2">
              Inaonyesha{" "}
              <span className="font-bold text-slate-700">
                {indexOfFirstRow + 1}
              </span>{" "}
              mpaka{" "}
              <span className="font-bold text-slate-700">
                {Math.min(indexOfLastRow, driverLedgerData.length)}
              </span>{" "}
              kati ya{" "}
              <span className="font-bold text-slate-700">
                {driverLedgerData.length}
              </span>{" "}
              safari
            </span>
            <div className="flex items-center gap-1.5 pr-2">
              <button
                onClick={() => setCurrentPage((prev) => Math.max(prev - 1, 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-gray-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-white disabled:cursor-not-allowed transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-xs font-bold text-slate-700 px-2">
                {currentPage} / {totalPages}
              </span>
              <button
                onClick={() =>
                  setCurrentPage((prev) => Math.min(prev + 1, totalPages))
                }
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-gray-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-white disabled:cursor-not-allowed transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ADVANCED INSIGHTS BOX */}
      <div className="bg-rose-50 border border-rose-100 p-5 rounded-2xl flex gap-3.5 items-start">
        <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
        <div className="text-xs text-rose-900 font-medium leading-relaxed">
          <span className="font-bold uppercase tracking-wider block mb-1 text-rose-700">
            Ripoti ya Udhibiti:
          </span>
          Kupoteza{" "}
          <span className="font-bold">
            {Math.round(metrics.wastedDistanceKM).toLocaleString()} KM
          </span>{" "}
          ni sawa na lori kufanya safari hewa barabarani. Chati zote mbili sasa
          zimepangwa vizuri na hazitakatika tena namba upande wa kushoto!
        </div>
      </div>
    </div>
  );
}
