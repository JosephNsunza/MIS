"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import {
  TrendingUp,
  Fuel,
  Wallet,
  Landmark,
  Milestone,
  Compass,
  ShieldAlert,
  BarChart3,
  Filter,
  ChevronDown,
  ChevronUp,
  X,
  AlertTriangle,
  Eye,
  EyeOff,
} from "lucide-react";

interface Trip {
  id: number;
  trip_date: string;
  trip_legs: any[];
  trip_expenses: any[];
}

interface DashboardMetrics {
  totalRevenue: number;
  totalFuelCost: number;
  totalExpectedFuelCost: number;
  totalFuelLeakage: number;
  totalOtherExpenses: number;
  netProfit: number;
  totalTrips: number;
  totalDistance: number;
  avgCPK: number;
}

export default function DashboardTab() {
  const [allTrips, setAllTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);

  // 🔐 IMEBADILISHWA: By default figures zinakuwa HIDDEN (false) ukurasa ukiload
  const [showFigures, setShowFigures] = useState<boolean>(false);

  // 🔐 Auto-Hide Timer ya Dakika 1 page ikiwa active (Itaanza tu mtumiaji akichagua kuonyesha)
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (showFigures) {
      timer = setTimeout(() => {
        setShowFigures(false);
      }, 60000); // Milisekunde 60,000 ni sawa na Dakika 1
    }
    return () => clearTimeout(timer);
  }, [showFigures]);

  // 🔐 Helper function ya ku-render fedha kulingana na state ya kijicho
  const renderMoney = (
    amount: number,
    prefix: string = "TSh ",
    suffix: string = "",
  ) => {
    if (!showFigures) return "••••••••••";
    return `${prefix}${Math.round(amount).toLocaleString()}${suffix}`;
  };

  // 🔐 Helper function kwa ajili ya takwimu zisizo za kifedha (kama KM)
  const renderValue = (value: any) => {
    if (!showFigures) return "•••••";
    return value;
  };

  // State ya kuficha na kuonyesha Filters bar
  const [showFilters, setShowFilters] = useState(false);

  // States za Date Filtering
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Main Metrics state
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    totalRevenue: 0,
    totalFuelCost: 0,
    totalExpectedFuelCost: 0,
    totalFuelLeakage: 0,
    totalOtherExpenses: 0,
    netProfit: 0,
    totalTrips: 0,
    totalDistance: 0,
    avgCPK: 0,
  });

  useEffect(() => {
    fetchDashboardData();
  }, []);

  useEffect(() => {
    calculateFilteredMetrics();
  }, [fromDate, toDate, allTrips]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const { data: trips, error } = await supabase.from("trips").select(`
          id,
          trip_date,
          trip_legs(*),
          trip_expenses(*)
        `);

      if (error) throw error;
      setAllTrips(trips || []);
    } catch (err: any) {
      console.error("❌ Kushindwa kuvuta data ya Dashboard:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const calculateFilteredMetrics = () => {
    let filtered = [...allTrips];

    if (fromDate) {
      filtered = filtered.filter((trip) => trip.trip_date >= fromDate);
    }
    if (toDate) {
      filtered = filtered.filter((trip) => trip.trip_date <= toDate);
    }

    let revenue = 0;
    let actualFuelCost = 0;
    let expectedFuelCost = 0;
    let fuelLeakage = 0;
    let other = 0;
    let distance = 0;
    let tripCount = filtered.length;

    filtered.forEach((trip) => {
      let tripExpectedLiters = 0;
      let tripActualLiters = 0;
      let tripFuelCost = 0;
      let tripBasePrice = 2800;

      const legs = trip.trip_legs || [];
      legs.forEach((leg: any) => {
        revenue += Number(leg.revenue || 0);
        distance += Number(leg.distance_km || 0);

        const calcLiters = Number(leg.calculated_fuel_liters || 0);
        const actualLiters = Number(leg.actual_fuel_liters || 0);

        tripExpectedLiters += calcLiters;
        tripActualLiters += actualLiters;

        const legActualCost = Number(leg.calculated_fuel_cost || 0);
        actualFuelCost += legActualCost;
        tripFuelCost += legActualCost;

        const avgPrice =
          actualLiters > 0
            ? legActualCost / actualLiters
            : Number(leg.base_fuel_price || 2800);

        if (Number(leg.base_fuel_price || 0) > 0) {
          tripBasePrice = Number(leg.base_fuel_price);
        }

        expectedFuelCost += calcLiters * avgPrice;
      });

      const tripLeakageLiters =
        tripActualLiters > tripExpectedLiters
          ? tripActualLiters - tripExpectedLiters
          : 0;

      if (tripLeakageLiters > 0) {
        const tripAvgPrice =
          tripActualLiters > 0
            ? tripFuelCost / tripActualLiters
            : tripBasePrice;

        fuelLeakage += tripLeakageLiters * tripAvgPrice;
      }

      const expenses = trip.trip_expenses || [];
      expenses.forEach((exp: any) => {
        other += Number(exp.amount || 0);
      });
    });

    const net = revenue - (actualFuelCost + other);
    const totalCost = actualFuelCost + other;
    const cpk = distance > 0 ? totalCost / distance : 0;

    setMetrics({
      totalRevenue: revenue,
      totalFuelCost: actualFuelCost,
      totalExpectedFuelCost: expectedFuelCost,
      totalFuelLeakage: Math.round(fuelLeakage),
      totalOtherExpenses: other,
      netProfit: net,
      totalTrips: tripCount,
      totalDistance: distance,
      avgCPK: cpk,
    });
  };

  const clearFilters = () => {
    setFromDate("");
    setToDate("");
  };

  const isFilterActive = fromDate || toDate;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <p className="text-slate-500 font-medium animate-pulse">
          Inaandaa takwimu za dashboard kutoka database...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-fadeIn">
      {/* HEADER BAR */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-800 tracking-wide">
            Live Dashboard
          </h2>
          <p className="text-slate-500 text-xs">
            Muhtasari wa kifedha na uendeshaji wa meli yako ya magari.
          </p>
        </div>

        {/* ACTION BUTTONS */}
        <div className="flex items-center space-x-2 self-end sm:self-auto">
          {/* 🔐 KITUFE CHA KIJICHO - Rangi na Pulse zinalingana na Hali ya sasa ya Default */}
          <button
            onClick={() => setShowFigures(!showFigures)}
            className={`flex items-center space-x-1.5 text-xs font-bold px-3 py-2 rounded-lg border transition shadow-sm ${
              showFigures
                ? "bg-slate-100 border-gray-300 text-slate-700 hover:bg-gray-200"
                : "bg-indigo-600 border-indigo-500 text-white hover:bg-indigo-500 animate-pulse"
            }`}
            title={
              showFigures ? "Ficha tarakimu zote" : "Onyesha tarakimu zote"
            }
          >
            {showFigures ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Show</span>
              </>
            )}
          </button>

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`relative flex items-center space-x-1.5 text-xs font-bold px-3 py-2 rounded-lg border transition ${
              showFilters
                ? "bg-slate-900 border-slate-900 text-white"
                : isFilterActive
                  ? "bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100"
                  : "bg-white border-gray-300 text-slate-700 hover:bg-gray-50"
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span>Mchujo (Filters)</span>
            {showFilters ? (
              <ChevronUp className="w-3 h-3 ml-0.5" />
            ) : (
              <ChevronDown className="w-3 h-3 ml-0.5" />
            )}

            {!showFilters && isFilterActive && (
              <span className="absolute -top-1 -right-1 flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
            )}
          </button>

          <button
            onClick={fetchDashboardData}
            className="bg-white border border-gray-300 text-slate-700 text-xs font-semibold px-3 py-2 rounded-lg hover:bg-gray-50 transition shadow-sm"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* 📅 COLLAPSIBLE DATE FILTERS */}
      {showFilters && (
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex flex-col md:flex-row items-end gap-4 animate-slideDown">
          <div className="grid grid-cols-2 gap-3 flex-1 w-full">
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 tracking-wider">
                Kuanzia (From Date)
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full border border-gray-200 bg-slate-50 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-700"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 tracking-wider">
                Mpaka (To Date)
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full border border-gray-200 bg-slate-50 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-700"
              />
            </div>
          </div>

          {isFilterActive && (
            <button
              onClick={clearFilters}
              className="w-full md:w-auto text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-4 py-2 rounded-lg transition shrink-0 flex items-center justify-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Ondoa Mchujo
            </button>
          )}
        </div>
      )}

      {/* STATUS INDICATOR */}
      {!showFilters && isFilterActive && (
        <div className="bg-emerald-50 text-emerald-800 text-[11px] font-semibold px-4 py-1.5 rounded-lg border border-emerald-100 flex justify-between items-center max-w-max">
          <span>
            Takwimu zimechujwa: {fromDate || "Mwanzo"} hadi {toDate || "Leo"}
          </span>
          <button
            onClick={clearFilters}
            className="ml-3 text-emerald-600 hover:text-rose-600 font-bold transition"
          >
            Futa
          </button>
        </div>
      )}

      {/* 💵 FINANCIAL CARDS BLOCK (MICHANGANUO YA FEDHA) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* TOTAL REVENUE */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex items-center space-x-3">
          <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-lg shrink-0">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">
              Total Revenue
            </p>
            <p className="text-sm font-black text-slate-800 mt-0.5">
              {renderMoney(metrics.totalRevenue)}
            </p>
          </div>
        </div>

        {/* FUEL EXPENSES (HALISI) */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex items-center space-x-3">
          <div className="p-2.5 bg-blue-50 text-blue-600 rounded-lg shrink-0">
            <Fuel className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">
              Actual Fuel Spent
            </p>
            <p className="text-sm font-black text-slate-800 mt-0.5">
              {renderMoney(metrics.totalFuelCost)}
            </p>
          </div>
        </div>

        {/* 🚨 FUEL LEAKAGE TRACKER CARD */}
        <div
          className={`p-4 rounded-xl border shadow-sm flex items-center space-x-3 transition-all ${metrics.totalFuelLeakage > 0 && showFigures ? "bg-rose-50 border-rose-200 animate-pulse" : "bg-white border-gray-200"}`}
        >
          <div
            className={`p-2.5 rounded-lg shrink-0 ${metrics.totalFuelLeakage > 0 && showFigures ? "bg-rose-600 text-white" : "bg-slate-100 text-slate-400"}`}
          >
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">
              Fuel Leakage Loss
            </p>
            <p
              className={`text-sm font-black mt-0.5 ${metrics.totalFuelLeakage > 0 && showFigures ? "text-rose-600 font-black" : "text-slate-500"}`}
            >
              {renderMoney(metrics.totalFuelLeakage)}
            </p>
          </div>
        </div>

        {/* OTHER EXPENSES */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex items-center space-x-3">
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-lg shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">
              Other Expenses
            </p>
            <p className="text-sm font-black text-slate-800 mt-0.5">
              {renderMoney(metrics.totalOtherExpenses)}
            </p>
          </div>
        </div>

        {/* NET PROFIT CARD */}
        <div
          className={`p-4 rounded-xl border shadow-sm flex items-center space-x-3 transition-all sm:col-span-2 lg:col-span-1 ${metrics.netProfit >= 0 ? "bg-emerald-600 border-emerald-600 text-white" : "bg-rose-600 border-rose-600 text-white"}`}
        >
          <div
            className={`p-2.5 rounded-lg shrink-0 ${metrics.netProfit >= 0 ? "bg-emerald-700 text-white" : "bg-rose-700 text-white"}`}
          >
            <Landmark className="w-4 h-4" />
          </div>
          <div>
            <p
              className={`text-[9px] font-bold uppercase tracking-wider ${metrics.netProfit >= 0 ? "text-emerald-200" : "text-rose-200"}`}
            >
              Est. Net Profit
            </p>
            <p className="text-sm font-black mt-0.5">
              {renderMoney(metrics.netProfit)}
            </p>
          </div>
        </div>
      </div>

      {/* 🚛 OPERATIONAL EFFICIENCY BLOCK */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* TOTAL TRIPS */}
        <div className="bg-slate-900 text-white p-6 rounded-xl shadow-md flex flex-col justify-between space-y-4">
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Safari (Trips Count)
            </p>
            <BarChart3 className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <p className="text-3xl font-black">
              {renderValue(metrics.totalTrips)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Katika muda ulioteuliwa
            </p>
          </div>
        </div>

        {/* TOTAL DISTANCE */}
        <div className="bg-slate-900 text-white p-6 rounded-xl shadow-md flex flex-col justify-between space-y-4">
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Umbali (Total KM)
            </p>
            <Milestone className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <p className="text-3xl font-black">
              {renderMoney(metrics.totalDistance, "", " KM")}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              KM zote zilizopigwa kwenye kipindi hiki
            </p>
          </div>
        </div>

        {/* AVERAGE CPK */}
        <div className="bg-slate-900 text-white p-6 rounded-xl shadow-md flex flex-col justify-between space-y-4">
          <div className="flex justify-between items-start">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Wastani wa CPK (Cost Per KM)
            </p>
            <Compass className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <p className="text-2xl font-black text-amber-400">
              {renderMoney(metrics.avgCPK, "TSh ", " / KM")}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Gharama ya kuendesha lori kwa KM 1 kwenye kipindi hiki
              (Ikijumuisha leakage)
            </p>
          </div>
        </div>
      </div>

      {/* INFOBAR */}
      <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl text-xs text-blue-700 flex gap-3 font-medium">
        <ShieldAlert className="w-5 h-5 shrink-0 text-blue-500" />
        <div>
          <span className="font-bold">Msaada wa Usimamizi:</span> Kadi ya{" "}
          <span className="font-bold text-rose-600">Fuel Leakage Loss</span>{" "}
          itawaka rangi ya waridi (rose) na ku-animate punde tu dereva yeyote
          atakapopewa lita nyingi za mafuta kuliko mahesabu ya kompyuta
          yaliyowekwa kwenye ruti husika. Net Profit yako sasa hivi inakatwa
          kulingana na pesa halisi iliyotoka kuzuia hasara fiche.
        </div>
      </div>
    </div>
  );
}
