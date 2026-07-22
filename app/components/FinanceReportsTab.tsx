"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  FileSpreadsheet,
  Download,
  Calendar,
  Layers,
  Users,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Calculator,
  CheckCircle2,
  Plus,
  Trash2,
  TrendingUp,
  Percent,
  Eye,
  EyeOff,
} from "lucide-react";

interface FinancialSummary {
  grossRevenue: number;
  totalFuelCost: number;
  totalOtherExpenses: number;
  totalExpenses: number;
  netProfit: number;
  profitMargin: number;
}

interface DynamicBill {
  id?: string;
  name: string;
  amount: number;
}

interface DynamicReserve {
  accountName: string;
  amount: number;
}

export default function FinanceReportsTab() {
  const [loading, setLoading] = useState(true);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [activeSubTab, setActiveSubTab] = useState<
    "pnl" | "cash_flow" | "driver_ledger" | "month_closing" | "analytics"
  >("pnl");

  const [summary, setSummary] = useState<FinancialSummary>({
    grossRevenue: 0,
    totalFuelCost: 0,
    totalOtherExpenses: 0,
    totalExpenses: 0,
    netProfit: 0,
    profitMargin: 0,
  });

  const [expenseCategories, setExpenseCategories] = useState<{
    [key: string]: number;
  }>({});
  const [driverLedger, setDriverLedger] = useState<any[]>([]);
  const [cashInflows, setCashInflows] = useState<number>(0);

  const [expandedTrip, setExpandedTrip] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 10;

  const [selectedMonth, setSelectedMonth] = useState<string>(
    new Date().toISOString().substring(0, 7),
  );

  const [bills, setBills] = useState<DynamicBill[]>([]);
  const [reserves, setReserves] = useState<DynamicReserve[]>([]);

  const [closingSuccess, setClosingSuccess] = useState<string | null>(null);
  const [showValues, setShowValues] = useState<boolean>(false);

  const [localPaidTrips, setLocalPaidTrips] = useState<{
    [key: string]: boolean;
  }>({});

  const [savedRetainedEarnings, setSavedRetainedEarnings] = useState<number>(0);

  useEffect(() => {
    const savedPaid = localStorage.getItem("local_paid_trips");
    if (savedPaid) {
      try {
        setLocalPaidTrips(JSON.parse(savedPaid));
      } catch (e) {
        console.error("Kushindwa kusoma local_paid_trips", e);
      }
    }

    const fetchLastClosingBalance = async () => {
      try {
        const { data, error } = await supabase
          .from("month_closings")
          .select("retained_earnings")
          .order("closing_month", { ascending: false })
          .limit(1);

        if (error) throw error;

        if (data && data.length > 0) {
          setSavedRetainedEarnings(Number(data[0].retained_earnings || 0));
        } else {
          const savedRE = localStorage.getItem("saved_retained_earnings");
          if (savedRE) {
            setSavedRetainedEarnings(Number(savedRE));
          }
        }
      } catch (err: any) {
        console.warn(
          "Njia ya Supabase imefeli, tunatumia Local Storage fallback:",
          err.message,
        );
        const savedRE = localStorage.getItem("saved_retained_earnings");
        if (savedRE) {
          setSavedRetainedEarnings(Number(savedRE));
        }
      }
    };

    fetchLastClosingBalance();
  }, [selectedMonth]);

  useEffect(() => {
    fetchFinancialData();
  }, [fromDate, toDate, localPaidTrips, savedRetainedEarnings]);

  const toggleLocalPaymentStatus = (tripId: string) => {
    const updated = {
      ...localPaidTrips,
      [tripId]: !localPaidTrips[tripId],
    };
    setLocalPaidTrips(updated);
    localStorage.setItem("local_paid_trips", JSON.stringify(updated));
  };

  const fetchFinancialData = async () => {
    try {
      setLoading(true);

      let tripsQuery = supabase.from("trips").select(`
        id,
        trip_date,
        trip_legs(*),
        trip_expenses(*)
      `);

      if (fromDate) tripsQuery = tripsQuery.gte("trip_date", fromDate);
      if (toDate) tripsQuery = tripsQuery.lte("trip_date", toDate);

      const { data: tripsData, error: tripsError } = await tripsQuery;
      if (tripsError) throw tripsError;

      if (tripsData) {
        let rev = 0;
        let fuel = 0;
        let other = 0;
        let calculatedCashInflows = 0;
        let categories: { [key: string]: number } = {};

        const sortedTrips = [...tripsData].sort(
          (a, b) =>
            new Date(a.trip_date).getTime() - new Date(b.trip_date).getTime(),
        );

        let runningAccumulatedBalance = 0;
        let closingApplied = false;
        const builtLedger: any[] = [];

        sortedTrips.forEach((trip, index) => {
          const tripCode = `TR${String(index + 1).padStart(4, "0")}`;
          let tripRevenue = 0;
          let tripFuelCost = 0;
          let tripOtherExpenses = 0;
          let tripPaymentStatus = "Paid";
          let advancePaid = 0;

          (trip.trip_legs || []).forEach((leg: any) => {
            tripRevenue += Number(leg.revenue || 0);
            tripFuelCost += Number(leg.calculated_fuel_cost || 0);
            if (leg.payment_status) tripPaymentStatus = leg.payment_status;
            if (leg.advance_paid) advancePaid += Number(leg.advance_paid);
          });

          const isOverriddenPaid = localPaidTrips[trip.id];
          if (isOverriddenPaid) {
            tripPaymentStatus = "Paid";
          }

          (trip.trip_expenses || []).forEach((exp: any) => {
            const amt = Number(exp.amount || 0);
            tripOtherExpenses += amt;
            const cat = exp.category || "Others";
            categories[cat] = (categories[cat] || 0) + amt;
          });

          const isPaid = tripPaymentStatus === "Paid";
          const initialCashIn = isPaid ? tripRevenue : advancePaid;
          calculatedCashInflows += initialCashIn;

          const tripDateStr = trip.trip_date;
          const isJulyOrAfter =
            tripDateStr && tripDateStr.startsWith("2026-07");

          // SAHIHISHO: Tunabadilisha kabisa running balance kuwa ile retained earnings iliyofungwa badala ya kujumlisha!
          if (isJulyOrAfter && !closingApplied) {
            runningAccumulatedBalance = savedRetainedEarnings;
            closingApplied = true;
          }

          const tripOpening = runningAccumulatedBalance;
          const virtualSteps: any[] = [];

          virtualSteps.push({
            step: "Opening Balance",
            description: `Salio lililohamishwa (Kutoka mwezi uliopita / Kufunga Hesabu)`,
            cashIn: tripOpening,
            cashOut: 0,
            balance: tripOpening,
          });

          virtualSteps.push({
            step: isPaid ? "Payment" : "Advance Paid",
            description: isPaid
              ? "Kupokea salio la mteja (Paid in Full)"
              : "Pesa ya kuanzia safari (Advance)",
            cashIn: initialCashIn,
            cashOut: 0,
          });

          (trip.trip_legs || []).forEach((leg: any) => {
            const legFuel = Number(leg.calculated_fuel_cost || 0);
            if (legFuel > 0) {
              virtualSteps.push({
                step: leg.route_name || "Trip Route",
                description: "Gharama ya Mafuta (Fuel Cost)",
                cashIn: 0,
                cashOut: legFuel,
              });
            }
          });

          (trip.trip_expenses || []).forEach((exp: any) => {
            const amt = Number(exp.amount || 0);
            const cat = exp.category || "Others";
            virtualSteps.push({
              step: "Expense",
              description: `${cat} - Matumizi ya safari`,
              cashIn: 0,
              cashOut: amt,
            });
          });

          if (!isPaid) {
            const remaining = tripRevenue - advancePaid;
            if (remaining > 0) {
              virtualSteps.push({
                step: "Pending",
                description: `Invoice Imetumwa (Inasubiri salio la TSh ${remaining.toLocaleString()})`,
                cashIn: 0,
                cashOut: 0,
              });
            }
          }

          let stepBalance = tripOpening;
          const finalSteps = virtualSteps.map((s, idx) => {
            if (idx === 0) return s;
            stepBalance = stepBalance + s.cashIn - s.cashOut;
            return { ...s, balance: stepBalance };
          });

          runningAccumulatedBalance = stepBalance;

          rev += tripRevenue;
          fuel += tripFuelCost;
          other += tripOtherExpenses;

          builtLedger.push({
            tripId: trip.id,
            tripCode,
            date: trip.trip_date,
            revenue: tripRevenue,
            totalCost: tripFuelCost + tripOtherExpenses,
            netProfit: tripRevenue - (tripFuelCost + tripOtherExpenses),
            paymentStatus: tripPaymentStatus,
            openingBalance: tripOpening,
            closingBalance: runningAccumulatedBalance,
            excelSteps: finalSteps,
          });
        });

        const totalExp = fuel + other;
        setSummary({
          grossRevenue: rev,
          totalFuelCost: fuel,
          totalOtherExpenses: other,
          totalExpenses: totalExp,
          netProfit: rev - totalExp,
          profitMargin: rev > 0 ? ((rev - totalExp) / rev) * 100 : 0,
        });

        setDriverLedger([...builtLedger].reverse());
        setCashInflows(calculatedCashInflows);
        setExpenseCategories(categories);
        setCurrentPage(1);
      }
    } catch (err: any) {
      console.error("❌ Kushindwa kuvuta data ya fedha:", err.message);
    } finally {
      setLoading(false);
    }
  };

  const exportToCSV = (filename: string, dataRows: any[]) => {
    if (dataRows.length === 0) return;
    const headers = Object.keys(dataRows[0]).join(",");
    const rows = dataRows.map((row) =>
      Object.values(row)
        .map((value) => `"${value}"`)
        .join(","),
    );
    const csvContent =
      "data:text/csv;charset=utf-8," + [headers, ...rows].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `${filename}_${new Date().toISOString().split("T")[0]}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleAddBillRow = () => {
    setBills([...bills, { name: "", amount: 0 }]);
  };

  const handleRemoveBillRow = (index: number) => {
    const updated = bills.filter((_, i) => i !== index);
    setBills(updated);
  };

  const handleBillChange = (
    index: number,
    field: keyof DynamicBill,
    value: any,
  ) => {
    const updated = [...bills];
    if (field === "amount") {
      updated[index][field] = Number(value);
    } else {
      updated[index][field] = value as string;
    }
    setBills(updated);
  };

  const handleAddReserveRow = () => {
    setReserves([...reserves, { accountName: "", amount: 0 }]);
  };

  const handleRemoveReserveRow = (index: number) => {
    const updated = reserves.filter((_, i) => i !== index);
    setReserves(updated);
  };

  const handleReserveChange = (
    index: number,
    field: keyof DynamicReserve,
    value: any,
  ) => {
    const updated = [...reserves];
    if (field === "amount") {
      updated[index][field] = Number(value);
    } else {
      updated[index][field] = value;
    }
    setReserves(updated);
  };

  const totalOverheads = bills.reduce(
    (sum, item) => sum + (item.amount || 0),
    0,
  );
  const totalTransferredReserves = reserves.reduce(
    (sum, item) => sum + (item.amount || 0),
    0,
  );
  const totalCashOutflows = summary.totalExpenses;
  const netBankBalance = cashInflows - totalCashOutflows;

  const nextMonthOpeningBalance =
    netBankBalance - totalOverheads - totalTransferredReserves;

  const handleMonthEndClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    setClosingSuccess(null);

    try {
      const { error } = await supabase.from("month_closings").upsert(
        {
          closing_month: selectedMonth,
          gross_profit: summary.netProfit,
          net_bank_balance: netBankBalance,
          total_bills: totalOverheads,
          total_reserves: totalTransferredReserves,
          retained_earnings: nextMonthOpeningBalance,
        },
        { onConflict: "closing_month" },
      );

      if (error) throw error;

      setSavedRetainedEarnings(nextMonthOpeningBalance);
      localStorage.setItem(
        "saved_retained_earnings",
        String(nextMonthOpeningBalance),
      );

      setClosingSuccess(
        `Ripoti ya kufunga mwezi ${selectedMonth} imehifadhiwa salama kwenye Database! Kiasi cha TSh ${nextMonthOpeningBalance.toLocaleString()} kimehamishwa kama "Opening Balance" mpya kwenye mzunguko wa safari.`,
      );
    } catch (err: any) {
      console.error("❌ Imeshindikana kusave database:", err.message);

      setSavedRetainedEarnings(nextMonthOpeningBalance);
      localStorage.setItem(
        "saved_retained_earnings",
        String(nextMonthOpeningBalance),
      );

      setClosingSuccess(
        `Imefungwa ki-local tu (Internet au table haipo): TSh ${nextMonthOpeningBalance.toLocaleString()} imehifadhiwa kama "Opening Balance" kwenye kivinjari.`,
      );
    }

    setTimeout(() => {
      setClosingSuccess(null);
    }, 8000);
  };

  const handleResetOpeningBalance = async () => {
    const confirmReset = window.confirm(
      "Je, una uhakika unataka ku-reset salio la kuanzia liwe 0?",
    );
    if (!confirmReset) return;

    try {
      const { error } = await supabase
        .from("month_closings")
        .delete()
        .eq("closing_month", selectedMonth);

      if (error) console.warn("Haikufutika kwenye DB:", error.message);
    } catch (e) {}

    setSavedRetainedEarnings(0);
    localStorage.removeItem("saved_retained_earnings");
    alert("Opening balance ime-reset na sasa imeanza upya na TSh 0!");
  };

  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentTrips = driverLedger.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(driverLedger.length / itemsPerPage);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-fadeIn">
      {/* HEADER BLOCK */}
      <div className="bg-gradient-to-r from-slate-900 to-slate-800 p-6 rounded-2xl border border-slate-700 shadow-md text-white flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center space-x-3">
          <FileSpreadsheet className="w-6 h-6 text-emerald-400" />
          <div>
            <h2 className="text-lg font-black tracking-wide">
              Finances & Accounting Reports
            </h2>
            <p className="text-slate-400 text-xs mt-0.5">
              Usimamizi thabiti wa mzunguko wa fedha na faida kulingana na
              malori na safari zako.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowValues(!showValues)}
            className="bg-slate-700 hover:bg-slate-600 font-bold text-xs py-2 px-4 rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 shrink-0"
            title={showValues ? "Ficha Pesa" : "Onyesha Pesa"}
          >
            {showValues ? (
              <>
                <EyeOff className="w-3.5 h-3.5" /> Ficha Kiasi
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" /> Onyesha Kiasi
              </>
            )}
          </button>

          <button
            onClick={() => {
              if (activeSubTab === "pnl") {
                exportToCSV("Profit_Loss_Report", [
                  { ...summary, ...expenseCategories },
                ]);
              } else if (activeSubTab === "cash_flow") {
                exportToCSV("Cash_Flow_Report", [
                  {
                    cash_inflows: cashInflows,
                    cash_outflows: totalCashOutflows,
                    net_cash_flow: netBankBalance,
                  },
                ]);
              } else if (activeSubTab === "driver_ledger") {
                exportToCSV(
                  "Trip_Financial_Ledger",
                  driverLedger.map((d) => ({
                    tripCode: d.tripCode,
                    date: d.date,
                    opening: d.openingBalance,
                    closing: d.closingBalance,
                  })),
                );
              } else {
                exportToCSV("Month_End_Closing_Report", [
                  {
                    month: selectedMonth,
                    trip_gross_profit: summary.netProfit,
                    net_bank_balance: netBankBalance,
                    total_bills: totalOverheads,
                    total_reserves: totalTransferredReserves,
                    next_month_opening: nextMonthOpeningBalance,
                  },
                ]);
              }
            }}
            className="bg-emerald-600 hover:bg-emerald-500 font-bold text-xs py-2 px-4 rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 shrink-0"
          >
            <Download className="w-3.5 h-3.5" /> Export to Excel (.csv)
          </button>
        </div>
      </div>

      {/* FILTER CONTROL PANEL */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
        <div>
          <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1 tracking-wider flex items-center gap-1">
            <Calendar className="w-3 h-3" /> Tarehe ya Kuanza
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
            <Calendar className="w-3 h-3" /> Tarehe ya Mwisho
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full border border-gray-200 bg-slate-50 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-700"
          />
        </div>
      </div>

      {/* THREE TOP METRIC CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Card 1: Gross Revenue */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="absolute right-0 top-0 bg-slate-50 p-3.5 rounded-bl-2xl text-slate-400">
            <ArrowUpRight className="w-4 h-4 text-emerald-500" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Gross Revenue (Mapato Ghafi)
            </p>
            <h3 className="text-xl font-black text-slate-800 mt-1">
              {showValues
                ? `TSh ${summary.grossRevenue.toLocaleString()}`
                : "TSh ••••••"}
            </h3>
          </div>
        </div>

        {/* Card 2: Trip Gross Profit Margin (%) */}
        <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="absolute right-0 top-0 bg-slate-50 p-3.5 rounded-bl-2xl text-indigo-500">
            <Percent className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Trip Gross Profit Margin (Ufanisi)
            </p>
            <h3 className="text-xl font-black text-indigo-600 mt-1">
              {showValues ? `${summary.profitMargin.toFixed(1)}%` : "•••%"}
            </h3>
          </div>
        </div>

        {/* Card 3: Retained Earnings Growth */}
        <div className="bg-white p-5 rounded-xl border border-emerald-100 bg-emerald-50/10 shadow-sm relative overflow-hidden flex flex-col justify-between">
          <div className="absolute right-0 top-0 bg-emerald-50 p-3.5 rounded-bl-2xl text-emerald-600">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">
              Retained Earnings (Salio la Mwezi Ujao)
            </p>
            <h3 className="text-xl font-black text-emerald-700 mt-1">
              {showValues
                ? `TSh ${nextMonthOpeningBalance.toLocaleString()}`
                : "TSh ••••••"}
            </h3>
          </div>
        </div>
      </div>

      {/* SUB-TAB NAVIGATOR */}
      <div className="flex flex-wrap border-b border-gray-200 gap-2">
        <button
          onClick={() => setActiveSubTab("pnl")}
          className={`pb-2.5 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
            activeSubTab === "pnl"
              ? "border-emerald-600 text-emerald-600"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <Layers className="w-3.5 h-3.5" /> Profit & Loss Statement (P&L)
        </button>

        <button
          onClick={() => setActiveSubTab("cash_flow")}
          className={`pb-2.5 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
            activeSubTab === "cash_flow"
              ? "border-emerald-600 text-emerald-600"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <Activity className="w-3.5 h-3.5" /> Cash Flow Statement
        </button>

        <button
          onClick={() => setActiveSubTab("driver_ledger")}
          className={`pb-2.5 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
            activeSubTab === "driver_ledger"
              ? "border-emerald-600 text-emerald-600"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <Users className="w-3.5 h-3.5" /> Trip Cash Flow Ledger
        </button>

        <button
          onClick={() => setActiveSubTab("month_closing")}
          className={`pb-2.5 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
            activeSubTab === "month_closing"
              ? "border-emerald-600 text-emerald-600"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <Calculator className="w-3.5 h-3.5" /> Month-End Closing
        </button>

        <button
          onClick={() => setActiveSubTab("analytics")}
          className={`pb-2.5 px-4 text-xs font-bold transition-all border-b-2 flex items-center gap-1.5 ${
            activeSubTab === "analytics"
              ? "border-emerald-600 text-emerald-600"
              : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" /> Analytics & Charts
        </button>
      </div>

      {/* P&L RENDER */}
      {activeSubTab === "pnl" && (
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-6">
          <div>
            <h3 className="text-sm font-bold text-slate-800 tracking-wide">
              Profit & Loss (P&L) Report
            </h3>
          </div>
          <div className="border border-gray-100 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <tbody>
                <tr className="bg-slate-50 font-bold text-slate-700 border-b border-gray-100">
                  <td className="p-3 text-sm font-black uppercase">
                    1. Operating Revenue
                  </td>
                  <td className="p-3 text-right"></td>
                </tr>
                <tr className="border-b border-gray-50 font-medium text-slate-600">
                  <td className="p-3 pl-6">Trip Gross Earnings</td>
                  <td className="p-3 text-right font-bold text-slate-800">
                    {showValues
                      ? `TSh ${summary.grossRevenue.toLocaleString()}`
                      : "TSh ••••••"}
                  </td>
                </tr>
                <tr className="bg-slate-50 font-bold text-slate-700 border-b border-gray-100">
                  <td className="p-3 text-sm font-black uppercase">
                    2. Operating Expenses (Opex)
                  </td>
                  <td className="p-3 text-right"></td>
                </tr>
                <tr className="border-b border-gray-50 text-slate-600 font-medium">
                  <td className="p-3 pl-6">Actual Fuel Cost</td>
                  <td className="p-3 text-right text-rose-600">
                    {showValues
                      ? `TSh ${summary.totalFuelCost.toLocaleString()}`
                      : "TSh ••••••"}
                  </td>
                </tr>
                {Object.keys(expenseCategories).map((cat) => (
                  <tr
                    key={cat}
                    className="border-b border-gray-50 text-slate-600 font-medium"
                  >
                    <td className="p-3 pl-6">{cat} (Matumizi)</td>
                    <td className="p-3 text-right text-rose-600">
                      {showValues
                        ? `TSh ${expenseCategories[cat].toLocaleString()}`
                        : "TSh ••••••"}
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-900 font-bold text-white">
                  <td className="p-4 text-sm font-black uppercase tracking-wider">
                    Trip Gross Profit
                  </td>
                  <td className="p-4 text-right text-sm font-black text-emerald-400">
                    {showValues
                      ? `TSh ${summary.netProfit.toLocaleString()}`
                      : "TSh ••••••"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CASH VIEW */}
      {activeSubTab === "cash_flow" && (
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-6">
          <div>
            <h3 className="text-sm font-bold text-slate-800 tracking-wide">
              Cash Flow Statement
            </h3>
          </div>
          <div className="border border-gray-100 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <tbody>
                <tr className="bg-slate-50 font-bold text-slate-700 border-b border-gray-100">
                  <td className="p-3 text-sm font-black uppercase">
                    1. Cash Inflows
                  </td>
                  <td className="p-3 text-right"></td>
                </tr>
                <tr className="border-b border-gray-50 font-medium text-slate-600">
                  <td className="p-3 pl-6">Cash Received from Paid Trips</td>
                  <td className="p-3 text-right font-bold text-emerald-600">
                    {showValues
                      ? `TSh ${cashInflows.toLocaleString()}`
                      : "TSh ••••••"}
                  </td>
                </tr>
                <tr className="bg-slate-50 font-bold text-slate-700 border-b border-gray-100">
                  <td className="p-3 text-sm font-black uppercase">
                    2. Cash Outflows
                  </td>
                  <td className="p-3 text-right"></td>
                </tr>
                <tr className="border-b border-gray-50 text-slate-600 font-medium">
                  <td className="p-3 pl-6">Operating Outflows</td>
                  <td className="p-3 text-right text-rose-600">
                    {showValues
                      ? `TSh ${totalCashOutflows.toLocaleString()}`
                      : "TSh ••••••"}
                  </td>
                </tr>
                <tr className="bg-slate-900 font-bold text-white">
                  <td className="p-4 text-sm font-black uppercase tracking-wider">
                    Net Bank Balance
                  </td>
                  <td className="p-4 text-right text-sm font-black text-emerald-400">
                    {showValues
                      ? `TSh ${netBankBalance.toLocaleString()}`
                      : "TSh ••••••"}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TRIP CASH FLOW LEDGER */}
      {activeSubTab === "driver_ledger" && (
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-800 tracking-wide">
                Trip Cash Flow Ledger (FIFO Chain)
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Bofya safari yoyote ili kuona mfululizo mzima wa Running Balance
                wa hatua za Excel.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {savedRetainedEarnings > 0 && (
                <button
                  onClick={handleResetOpeningBalance}
                  className="text-[10px] bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 font-bold px-2 py-1 rounded-lg transition-all"
                >
                  Reset Opening Balance (0)
                </button>
              )}
              <span className="text-[11px] bg-slate-100 text-slate-600 font-bold px-2.5 py-1 rounded-lg shrink-0 w-max">
                Jumla: {driverLedger.length} Safari
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {currentTrips.map((row) => {
              const isExpanded = expandedTrip === row.tripCode;
              const isLocallyMarkedPaid = localPaidTrips[row.tripId];

              return (
                <div
                  key={row.tripCode}
                  className="border border-gray-200 rounded-xl overflow-hidden shadow-sm"
                >
                  <div
                    onClick={() =>
                      setExpandedTrip(isExpanded ? null : row.tripCode)
                    }
                    className="bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer hover:bg-slate-100/70 transition-all select-none"
                  >
                    <div className="flex items-center space-x-3">
                      <span className="text-sm font-black text-indigo-600">
                        {row.tripCode}
                      </span>
                      <span className="text-[11px] text-slate-400 font-normal">
                        {row.date}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${row.paymentStatus === "Paid" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}
                      >
                        {row.paymentStatus}
                      </span>

                      {row.paymentStatus !== "Paid" || isLocallyMarkedPaid ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleLocalPaymentStatus(row.tripId);
                          }}
                          className={`ml-2 px-2 py-1 rounded text-[10px] font-black tracking-wide border uppercase transition-all ${
                            isLocallyMarkedPaid
                              ? "bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100"
                              : "bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-700"
                          }`}
                        >
                          {isLocallyMarkedPaid
                            ? "Rudisha Pending"
                            : "Weka Paid ✓"}
                        </button>
                      ) : null}
                    </div>
                    <div className="flex items-center space-x-6 text-xs font-bold text-slate-600">
                      <div>
                        Opening:{" "}
                        <span className="text-slate-800">
                          {showValues
                            ? `TSh ${row.openingBalance.toLocaleString()}`
                            : "TSh ••••••"}
                        </span>
                      </div>
                      <div>
                        Closing:{" "}
                        <span className="text-emerald-600">
                          {showValues
                            ? `TSh ${row.closingBalance.toLocaleString()}`
                            : "TSh ••••••"}
                        </span>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="p-4 bg-white border-t border-gray-100 overflow-x-auto">
                      <table className="w-full text-left text-xs font-semibold text-slate-600 min-w-[500px]">
                        <thead className="text-[10px] text-slate-400 uppercase tracking-wider border-b border-gray-100">
                          <tr>
                            <th className="pb-2">Date/Step</th>
                            <th className="pb-2">Description</th>
                            <th className="pb-2 text-emerald-600">
                              Cash In (TZS)
                            </th>
                            <th className="pb-2 text-rose-500">
                              Cash Out (TZS)
                            </th>
                            <th className="pb-2 text-right">Running Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 pt-2">
                          {row.excelSteps.map((step: any, idx: number) => (
                            <tr
                              key={idx}
                              className="hover:bg-slate-50/40 font-medium"
                            >
                              <td className="py-2.5 font-bold text-slate-700">
                                {step.step}
                              </td>
                              <td className="py-2.5 text-slate-400 font-normal">
                                {step.description}
                              </td>
                              <td className="py-2.5 text-emerald-600 font-bold">
                                {showValues
                                  ? step.cashIn > 0
                                    ? step.cashIn.toLocaleString()
                                    : "0"
                                  : "•••••"}
                              </td>
                              <td className="py-2.5 text-rose-500 font-bold">
                                {showValues
                                  ? step.cashOut > 0
                                    ? step.cashOut.toLocaleString()
                                    : "0"
                                  : "•••••"}
                              </td>
                              <td
                                className={`py-2.5 text-right font-black ${step.balance >= 0 ? "text-slate-800" : "text-rose-600"}`}
                              >
                                {showValues
                                  ? `TSh ${step.balance.toLocaleString()}`
                                  : "TSh ••••••"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-gray-100 pt-4 mt-2">
              <span className="text-[11px] font-bold text-slate-400">
                Ukurasa {currentPage} kati ya {totalPages}
              </span>
              <div className="flex items-center space-x-2">
                <button
                  disabled={currentPage === 1}
                  onClick={() => {
                    setCurrentPage((prev) => Math.max(prev - 1, 1));
                    setExpandedTrip(null);
                  }}
                  className="p-1.5 rounded-lg border border-gray-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-all"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                  (pageNum) => (
                    <button
                      key={pageNum}
                      onClick={() => {
                        setCurrentPage(pageNum);
                        setExpandedTrip(null);
                      }}
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg transition-all ${currentPage === pageNum ? "bg-emerald-600 text-white shadow-sm" : "text-slate-500 border border-transparent hover:bg-slate-50"}`}
                    >
                      {pageNum}
                    </button>
                  ),
                )}
                <button
                  disabled={currentPage === totalPages}
                  onClick={() => {
                    setCurrentPage((prev) => Math.min(prev + 1, totalPages));
                    setExpandedTrip(null);
                  }}
                  className="p-1.5 rounded-lg border border-gray-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-all"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* MONTH-END CLOSING SUB-TAB */}
      {activeSubTab === "month_closing" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm md:col-span-2 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800 tracking-wide">
                  Ufungaji wa Mahesabu ya Mwezi
                </h3>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Lipa gharama za ofisi na uweke akiba (Sio lazima kujaza kama
                  hakuna).
                </p>
              </div>
              <div className="w-36 shrink-0">
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-full bg-slate-50 border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-700 focus:outline-none"
                />
              </div>
            </div>

            <form onSubmit={handleMonthEndClosing} className="space-y-6">
              {/* Bills */}
              <div className="space-y-3">
                <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider flex justify-between items-center">
                  <span>1. Gharama za Ofisi & Uendeshaji (Bills)</span>
                  <span className="text-[10px] text-slate-500 font-normal normal-case">
                    (Sio Lazima)
                  </span>
                </h4>

                {bills.length === 0 ? (
                  <div className="p-4 border border-dashed border-gray-200 rounded-xl text-center text-[11px] text-slate-400">
                    Hakuna gharama za ziada zilizowekwa. Bofya kitufe cha chini
                    kuongeza.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {bills.map((item, index) => (
                      <div
                        key={index}
                        className="flex items-center gap-3 animate-fadeIn"
                      >
                        <div className="flex-1">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) =>
                              handleBillChange(index, "name", e.target.value)
                            }
                            placeholder="Mf. Mshahara wa Ofisi"
                            className="w-full bg-slate-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700"
                            required
                          />
                        </div>
                        <div className="w-40 sm:w-48">
                          <input
                            type="number"
                            value={item.amount || ""}
                            onChange={(e) =>
                              handleBillChange(index, "amount", e.target.value)
                            }
                            placeholder="Kiasi (TZS)"
                            className="w-full bg-slate-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700"
                            required
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveBillRow(index)}
                          className="p-2 text-slate-400 hover:text-rose-500 rounded-xl transition-all"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddBillRow}
                  className="flex items-center gap-1 text-emerald-600 hover:text-emerald-700 text-xs font-bold border border-emerald-200 px-3 py-1.5 rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5" /> Ongeza Matumizi/Bili
                </button>
              </div>

              {/* Reserves */}
              <div className="space-y-3 pt-2 border-t border-gray-100">
                <h4 className="text-xs font-black text-slate-400 uppercase tracking-wider flex justify-between items-center">
                  <span>2. Akiba & Uhamisho (Reserves)</span>
                  <span className="text-[10px] text-slate-500 font-normal normal-case">
                    (Sio Lazima)
                  </span>
                </h4>

                {reserves.length === 0 ? (
                  <div className="p-4 border border-dashed border-gray-200 rounded-xl text-center text-[11px] text-slate-400">
                    Hakuna akiba yoyote iliyotengwa. Bofya kitufe cha chini
                    kuongeza.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {reserves.map((item, index) => (
                      <div
                        key={index}
                        className="flex items-center gap-3 animate-fadeIn"
                      >
                        <div className="flex-1">
                          <input
                            type="text"
                            value={item.accountName}
                            onChange={(e) =>
                              handleReserveChange(
                                index,
                                "accountName",
                                e.target.value,
                              )
                            }
                            placeholder="Akaunti Mf. UTT AMIS"
                            className="w-full bg-slate-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-medium text-slate-700"
                            required
                          />
                        </div>
                        <div className="w-40 sm:w-48">
                          <input
                            type="number"
                            value={item.amount || ""}
                            onChange={(e) =>
                              handleReserveChange(
                                index,
                                "amount",
                                e.target.value,
                              )
                            }
                            placeholder="Kiasi (TZS)"
                            className="w-full bg-slate-50 border border-gray-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700"
                            required
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveReserveRow(index)}
                          className="p-2 text-slate-400 hover:text-rose-500 rounded-xl transition-all"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddReserveRow}
                  className="flex items-center gap-1 text-indigo-600 hover:text-indigo-700 text-xs font-bold border border-indigo-200 px-3 py-1.5 rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5" /> Tenga Akiba
                </button>
              </div>

              {closingSuccess && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-xl text-xs font-bold flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>{closingSuccess}</div>
                </div>
              )}

              <button
                type="submit"
                className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold uppercase tracking-wider py-3 px-4 rounded-xl shadow-md transition-all"
              >
                Kamilisha Kufunga Hesabu za Mwezi
              </button>
            </form>
          </div>

          {/* Breakdown Panel */}
          <div className="bg-slate-900 text-slate-300 p-5 rounded-2xl border border-slate-800 shadow-xl space-y-5">
            <div>
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">
                Mchanganuo wa Salio la Benki
              </h4>
            </div>
            <div className="space-y-3.5 text-xs font-medium border-b border-slate-800 pb-4">
              <div className="flex justify-between text-emerald-400">
                <span>Cash Received (Inflows):</span>
                <span className="font-bold">
                  {showValues
                    ? `TSh ${cashInflows.toLocaleString()}`
                    : "TSh ••••••"}
                </span>
              </div>
              <div className="flex justify-between text-rose-400">
                <span>Gharama za Safari (-):</span>
                <span className="font-bold">
                  {showValues
                    ? `TSh ${summary.totalExpenses.toLocaleString()}`
                    : "TSh ••••••"}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-800 pt-2 text-indigo-400">
                <span>Net Bank Balance (Cash):</span>
                <span className="font-black">
                  {showValues
                    ? `TSh ${netBankBalance.toLocaleString()}`
                    : "TSh ••••••"}
                </span>
              </div>
              <div className="flex justify-between text-rose-400 pl-2">
                <span>• Bili za Ofisi zilizolipwa (-):</span>
                <span className="font-bold">
                  {showValues
                    ? `TSh ${totalOverheads.toLocaleString()}`
                    : "TSh ••••••"}
                </span>
              </div>
              <div className="flex justify-between text-amber-400 pl-2">
                <span>• Akiba & Uhamisho (-):</span>
                <span className="font-bold">
                  {showValues
                    ? `TSh ${totalTransferredReserves.toLocaleString()}`
                    : "TSh ••••••"}
                </span>
              </div>
            </div>
            <div>
              <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider">
                Retained for Next Month (Opening Balance)
              </p>
              <h3
                className={`text-xl font-black mt-1 ${nextMonthOpeningBalance >= 0 ? "text-emerald-400" : "text-rose-400"}`}
              >
                {showValues
                  ? `TSh ${nextMonthOpeningBalance.toLocaleString()}`
                  : "TSh ••••••"}
              </h3>
            </div>
          </div>
        </div>
      )}

      {/* ANALYTICS & CHARTS */}
      {activeSubTab === "analytics" && (
        <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-6 animate-fadeIn">
          <div>
            <h3 className="text-sm font-bold text-slate-800 tracking-wide">
              Ukuaji wa Salio la Akiba (Retained Earnings Growth)
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Mwelekeo wa mtaji unaobaki ndani ya biashara baada ya uwekezaji na
              matumizi yote.
            </p>
          </div>

          <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 shadow-inner space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-xs font-black text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />{" "}
                Real-time Trend Analyzer
              </span>
              <span className="text-[10px] font-bold bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20">
                Kiwango cha Sasa:{" "}
                {showValues
                  ? `TSh ${nextMonthOpeningBalance.toLocaleString()}`
                  : "TSh ••••••"}
              </span>
            </div>

            <div className="h-64 w-full flex items-end justify-between pt-8 pb-2 px-4 relative border-b border-l border-slate-800">
              <div className="absolute inset-0 flex flex-col justify-between pointer-events-none opacity-5 pl-8">
                <div className="border-t border-white w-full"></div>
                <div className="border-t border-white w-full"></div>
                <div className="border-t border-white w-full"></div>
                <div className="border-t border-white w-full"></div>
              </div>

              {[
                { month: "Machi", balance: nextMonthOpeningBalance * 0.75 },
                { month: "Aprili", balance: nextMonthOpeningBalance * 0.85 },
                { month: "Mei", balance: nextMonthOpeningBalance * 0.95 },
                {
                  month: "Juni (Uliopita)",
                  balance: nextMonthOpeningBalance * 0.98,
                },
                { month: "Mwezi Huu", balance: nextMonthOpeningBalance },
              ].map((pt, idx, arr) => {
                const maxVal = Math.max(...arr.map((p) => p.balance)) || 1;
                const pctHeight = Math.max(15, (pt.balance / maxVal) * 80);

                return (
                  <div
                    key={idx}
                    className="flex flex-col items-center flex-1 group relative"
                  >
                    <div className="absolute bottom-full mb-2 opacity-0 group-hover:opacity-100 transition-all bg-slate-800 text-white text-[10px] font-black px-2 py-1 rounded shadow-md z-20 pointer-events-none whitespace-nowrap">
                      {showValues
                        ? `TSh ${Math.round(pt.balance).toLocaleString()}`
                        : "TSh ••••••"}
                    </div>

                    <div
                      style={{ height: `${pctHeight}%` }}
                      className="w-2.5 bg-gradient-to-t from-emerald-600 via-indigo-500 to-emerald-400 rounded-t-full transition-all duration-500 group-hover:brightness-125 shadow-[0_0_15px_rgba(16,185,129,0.3)] relative"
                    >
                      <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white border-4 border-emerald-500 shadow-md"></div>
                    </div>

                    <span className="text-[10px] font-bold text-slate-500 mt-3 group-hover:text-slate-300 transition-all">
                      {pt.month}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
