"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import {
  FileText,
  Calendar,
  Truck,
  User,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Edit2,
  Check,
  X,
  Info,
  Filter,
  Plus,
  Trash2,
  Mail,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface Trip {
  id: number;
  trip_code: string;
  trip_type: string;
  trip_date: string;
  edit_count: number;
  trucks: { id: number; plate_number: string; model: string } | null;
  drivers: { id: number; full_name: string } | null;
  trip_legs: any[];
  trip_expenses: any[];
}

export default function TripsTab() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [filteredTrips, setFilteredTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);

  // States za Date Filtering
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // State ya Accordion
  const [expandedTripId, setExpandedTripId] = useState<number | null>(null);

  // States za Editing (Core Trip Data)
  const [editingTrip, setEditingTrip] = useState<Trip | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editTruckId, setEditTruckId] = useState<string>("");
  const [editDriverId, setEditDriverId] = useState<string>("");
  const [saving, setSaving] = useState(false);

  // States za Kuongeza Gharama Mpya Ndani ya Modal
  const [editExpenses, setEditExpenses] = useState<any[]>([]);
  const [newExpenseCategory, setNewExpenseCategory] = useState("");
  const [newExpenseAmount, setNewExpenseAmount] = useState("");
  const [newExpenseDesc, setNewExpenseDesc] = useState("");

  // Lists za dropdown kwenye Modal
  const [allTrucks, setAllTrucks] = useState<any[]>([]);
  const [allDrivers, setAllDrivers] = useState<any[]>([]);

  // STATE MPYA ZA PAGINATION (UKOMO WA SAFARI 10)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 10;

  useEffect(() => {
    fetchTrips();
    fetchTrucksAndDrivers();
  }, []);

  // Kila tarehe za filter zikibadilika, fanya filtering kwenye frontend live
  useEffect(() => {
    applyFilters();
  }, [fromDate, toDate, trips]);

  const fetchTrips = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from("trips")
        .select(
          `
          id, trip_code, trip_type, trip_date, edit_count,
          trucks(id, plate_number, model),
          drivers(id, full_name),
          trip_legs(*),
          trip_expenses(*)
        `,
        )
        .order("trip_date", { ascending: false });

      if (error) throw error;

      // 🛠️ TUNASAFISHA DATA HAPA ILI KUTATUA HITILAFU YA TYPESCRIPT
      const formattedTrips = (data || []).map((trip: any) => ({
        ...trip,
        // Kama Supabase inarudisha array, tunachukua gari la kwanza, la sivyo tunabaki nalo kama lilivyo
        trucks: Array.isArray(trip.trucks)
          ? trip.trucks[0] || null
          : trip.trucks || null,
        // Kama Supabase inarudisha array, tunachukua dereva wa kwanza, la sivyo tunabaki nalo kama lilivyo
        drivers: Array.isArray(trip.drivers)
          ? trip.drivers[0] || null
          : trip.drivers || null,
      }));

      setTrips(formattedTrips as unknown as Trip[]);
    } catch (err: any) {
      alert(`Imeshindwa kuvuta trips: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchTrucksAndDrivers = async () => {
    try {
      const { data: trucks } = await supabase
        .from("trucks")
        .select("id, plate_number");
      const { data: drivers } = await supabase
        .from("drivers")
        .select("id, full_name");
      setAllTrucks(trucks || []);
      setAllDrivers(drivers || []);
    } catch (err: any) {
      console.error("❌ Makosa kuvuta data za magari/madereva:", err.message);
    }
  };

  const applyFilters = () => {
    let result = [...trips];

    if (fromDate) {
      result = result.filter((trip) => trip.trip_date >= fromDate);
    }

    if (toDate) {
      result = result.filter((trip) => trip.trip_date <= toDate);
    }

    setFilteredTrips(result);
    setCurrentPage(1); // Rudisha ukurasa wa kwanza kama tarehe zikichujwa upya
  };

  const clearFilters = () => {
    setFromDate("");
    setToDate("");
  };

  const calculateTripSummary = (legs: any[], expenses: any[]) => {
    const revenue = legs.reduce(
      (sum, leg) => sum + Number(leg.revenue || 0),
      0,
    );
    const fuelCost = legs.reduce(
      (sum, leg) => sum + Number(leg.calculated_fuel_cost || 0),
      0,
    );
    const otherExp = expenses.reduce(
      (sum, exp) => sum + Number(exp.amount || 0),
      0,
    );
    const netProfit = revenue - (fuelCost + otherExp);
    return { revenue, fuelCost, otherExp, netProfit };
  };

  const toggleExpand = (id: number) => {
    setExpandedTripId(expandedTripId === id ? null : id);
  };

  const startEdit = (trip: Trip, e: React.MouseEvent) => {
    e.stopPropagation();
    if (trip.edit_count >= 1) {
      alert(
        "Safari hii ishafanyiwa marekebisho mara moja. Haiwezi kubadilishwa tena!",
      );
      return;
    }
    setEditingTrip(trip);
    setEditDate(trip.trip_date);
    setEditTruckId(trip.trucks?.id ? trip.trucks.id.toString() : "");
    setEditDriverId(trip.drivers?.id ? trip.drivers.id.toString() : "");

    setEditExpenses(trip.trip_expenses ? [...trip.trip_expenses] : []);
    setNewExpenseCategory("");
    setNewExpenseAmount("");
    setNewExpenseDesc("");
  };

  const shareToOfficeEmail = async (trip: Trip, e: React.MouseEvent) => {
    e.stopPropagation();

    const { revenue, fuelCost, otherExp, netProfit } = calculateTripSummary(
      trip.trip_legs,
      trip.trip_expenses,
    );

    const officeEmail = "office@mkusageneraltrades.com";
    const emailSubject = `[TRIP REPORT] - Code: ${trip.trip_code} (${trip.trip_date})`;

    let bodyText = `HODI OFISINI,\n\n`;
    bodyText += `HAPA KUNA RIPOTI KAMILI YA SAFARI:\n`;
    bodyText += `========================================\n`;
    bodyText += `Trip Code: ${trip.trip_code}\n`;
    bodyText += `Aina ya Safari: ${trip.trip_type}\n`;
    bodyText += `Tarehe: ${trip.trip_date}\n`;
    bodyText += `Gari (Truck): ${trip.trucks?.plate_number || "N/A"}\n`;
    bodyText += `Dereva (Driver): ${trip.drivers?.full_name || "N/A"}\n`;
    bodyText += `========================================\n\n`;

    bodyText += `MCHANGANUO WA KIFEDHA (FINANCIAL SUMMARY):\n`;
    bodyText += `Total Revenue: TSh ${revenue.toLocaleString()}\n`;
    bodyText += `Total Fuel Cost: TSh ${fuelCost.toLocaleString()}\n`;
    bodyText += `Other Expenses: TSh ${otherExp.toLocaleString()}\n`;
    bodyText += `Net Profit: TSh ${netProfit.toLocaleString()}\n`;
    bodyText += `----------------------------------------\n\n`;

    if (trip.trip_legs && trip.trip_legs.length > 0) {
      bodyText += `MCHANGANUO WA NJIA NA MIZIGO (LEGS):\n`;
      trip.trip_legs.forEach((leg, index) => {
        bodyText += `Leg ${index + 1}: ${leg.origin} -> ${leg.destination} [${leg.leg_status}]\n`;
        bodyText += `   Mteja: ${leg.customer_name || "N/A"} | Mzigo: ${leg.cargo_type || "N/A"}\n`;
        bodyText += `   Uzito: ${leg.weight_tons} Tani | Revenue: TSh ${Number(leg.revenue).toLocaleString()}\n`;
        bodyText += `   Umbali: ${leg.distance_km} KM | Kadirio la Mafuta: ${Number(leg.calculated_fuel_liters).toFixed(1)} L\n\n`;
      });
    }

    if (trip.trip_expenses && trip.trip_expenses.length > 0) {
      bodyText += `MCHANGANUO WA GHARAMA ZA NJIANI (EXPENSES):\n`;
      trip.trip_expenses.forEach((exp) => {
        bodyText += `- ${exp.category}: TSh ${Number(exp.amount).toLocaleString()}${exp.description ? ` (${exp.description})` : ""}\n`;
      });
      bodyText += `========================================\n\n`;
    }

    bodyText += `Ripoti hii imetolewa kutoka kwenye Fleet Management System.\n`;

    try {
      await navigator.clipboard.writeText(bodyText);
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${officeEmail}&su=${encodeURIComponent(emailSubject)}`;
      alert(
        `✅ Ripoti ya safari ${trip.trip_code} imekiliwa (Copied) kikamilifu!\n\nKivinjari kitafungua ukurasa wa kutuma Email sasa hivi. Bonyeza tu 'Paste' (Ctrl+V) kwenye eneo la ujumbe.`,
      );
      window.open(gmailUrl, "_blank");
    } catch (err) {
      window.location.href = `mailto:${officeEmail}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(bodyText)}`;
    }
  };

  const handleAddExpenseLocal = () => {
    if (!newExpenseCategory || !newExpenseAmount) {
      alert("Tafadhali jaza Aina ya Gharama na Kiasi!");
      return;
    }

    const newLocalExp = {
      id: null,
      trip_id: editingTrip?.id,
      category: newExpenseCategory,
      amount: parseFloat(newExpenseAmount),
      description: newExpenseDesc,
    };

    setEditExpenses([...editExpenses, newLocalExp]);
    setNewExpenseCategory("");
    setNewExpenseAmount("");
    setNewExpenseDesc("");
  };

  const handleRemoveExpenseLocal = (index: number) => {
    const temp = [...editExpenses];
    temp.splice(index, 1);
    setEditExpenses(temp);
  };

  const saveTripEdit = async () => {
    if (!editingTrip) return;
    setSaving(true);

    try {
      const updatedFields: any = {
        trip_date: editDate,
        edit_count: editingTrip.edit_count + 1,
      };

      if (editTruckId) updatedFields.truck_id = parseInt(editTruckId);
      if (editDriverId) updatedFields.driver_id = parseInt(editDriverId);

      const { error: tripError } = await supabase
        .from("trips")
        .update(updatedFields)
        .eq("id", editingTrip.id);

      if (tripError) throw tripError;

      const newExpensesToInsert = editExpenses
        .filter((exp) => exp.id === null)
        .map((exp) => ({
          trip_id: editingTrip.id,
          category: exp.category,
          amount: exp.amount,
          description: exp.description,
        }));

      if (newExpensesToInsert.length > 0) {
        const { error: expError } = await supabase
          .from("trip_expenses")
          .insert(newExpensesToInsert);

        if (expError) throw expError;
      }

      alert(
        `Taarifa za safari ${editingTrip.trip_code} zimeboreshwa kikamilifu!`,
      );
      setEditingTrip(null);
      fetchTrips();
    } catch (err: any) {
      alert(`Imefeli kusave: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  // KIKOKOTOO CHA KI-UTOMATIKI CHA PAGINATION (TRIP LOGS)
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentTrips = filteredTrips.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(filteredTrips.length / itemsPerPage);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <p className="text-slate-500 font-medium animate-pulse">
          Inavuta orodha ya safari kutoka database...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12">
      {/* HEADER */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 tracking-wide">
            Trip Logs & History
          </h2>
          <p className="text-slate-500 text-sm">
            Tazama, filter na uchambue safari zote zilizofanyika.
          </p>
        </div>
        <button
          onClick={fetchTrips}
          className="bg-white border border-gray-300 text-slate-700 text-xs font-semibold px-4 py-2 rounded-lg hover:bg-gray-50 transition shadow-sm self-end md:self-auto"
        >
          Refresh Data
        </button>
      </div>

      {/* 📅 SEHEMU YA MCHUNGUJO (DATE FILTERS BAR) */}
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex flex-wrap items-end gap-4">
        <div className="flex items-center space-x-2 text-slate-700 font-bold text-xs uppercase tracking-wider shrink-0 mb-2 md:mb-0">
          <Filter className="w-4 h-4 text-emerald-600" />
          <span>Filter kwa Tarehe:</span>
        </div>

        <div className="grid grid-cols-2 gap-3 flex-1 min-w-[260px]">
          <div>
            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">
              Kuanzia (From)
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full border border-gray-200 bg-slate-50 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">
              Mpaka (To)
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full border border-gray-200 bg-slate-50 rounded-lg p-2 text-xs outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
            />
          </div>
        </div>

        {(fromDate || toDate) && (
          <button
            onClick={clearFilters}
            className="text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-3 py-2 rounded-lg transition shrink-0"
          >
            Futa Filter
          </button>
        )}
      </div>

      {/* EDIT MODAL DIALOG */}
      {editingTrip && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-xl shadow-xl border p-6 w-full max-w-lg my-8 animate-scaleUp">
            <h3 className="text-base font-bold text-slate-900 mb-2 flex items-center gap-2">
              <Edit2 className="w-4 h-4 text-emerald-600" /> Maboresho ya Safari{" "}
              {editingTrip.trip_code}
            </h3>
            <p className="text-xs text-amber-600 font-medium bg-amber-50 p-2.5 rounded-lg border border-amber-100 mb-4 flex gap-2">
              <Info className="w-4 h-4 shrink-0" />
              <span>
                Onyo: Ukishasave mabadiliko haya mara hii moja, hutaweza
                kubadilisha taarifa hizi tena!
              </span>
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">
                  Badilisha Tarehe ya Safari
                </label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">
                  Badilisha Gari (Truck)
                </label>
                <select
                  value={editTruckId}
                  onChange={(e) => setEditTruckId(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-sm bg-white outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 font-medium"
                >
                  <option value="">Chagua Gari</option>
                  {allTrucks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.plate_number}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">
                  Badilisha Dereva (Driver)
                </label>
                <select
                  value={editDriverId}
                  onChange={(e) => setEditDriverId(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg p-2.5 text-sm bg-white outline-none focus:ring-2 focus:ring-emerald-500 text-slate-700 font-medium"
                >
                  <option value="">Chagua Dereva</option>
                  {allDrivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <hr className="border-gray-100" />

              <div className="space-y-2">
                <label className="block text-xs font-black text-slate-700 uppercase tracking-wider">
                  Gharama za Safari (Expenses)
                </label>

                {editExpenses.length > 0 && (
                  <div className="border border-gray-200 rounded-lg overflow-hidden divide-y divide-gray-100 text-xs bg-slate-50/50 max-h-32 overflow-y-auto mb-3">
                    {editExpenses.map((exp, index) => (
                      <div
                        key={index}
                        className="p-2.5 flex justify-between items-center"
                      >
                        <div>
                          <span className="font-bold text-slate-800">
                            {exp.category}
                          </span>
                          {exp.description && (
                            <span className="text-gray-400 block text-[10px]">
                              {exp.description}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center space-x-2">
                          <span className="font-extrabold text-rose-600">
                            TSh {Number(exp.amount).toLocaleString()}
                          </span>
                          {exp.id === null && (
                            <button
                              type="button"
                              onClick={() => handleRemoveExpenseLocal(index)}
                              className="text-gray-400 hover:text-rose-600 p-0.5 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="bg-slate-50 p-3 rounded-xl border border-gray-200 space-y-2">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">
                    Ongeza Gharama Iliyosahaulika:
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Mf. Chakula, Polisi, n.k"
                      value={newExpenseCategory}
                      onChange={(e) => setNewExpenseCategory(e.target.value)}
                      className="border border-gray-300 rounded-md p-1.5 text-xs outline-none bg-white font-medium"
                    />
                    <input
                      type="number"
                      placeholder="Kiasi (TSh)"
                      value={newExpenseAmount}
                      onChange={(e) => setNewExpenseAmount(e.target.value)}
                      className="border border-gray-300 rounded-md p-1.5 text-xs outline-none bg-white font-medium"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Maelezo ya ziada (Sio lazima)"
                      value={newExpenseDesc}
                      onChange={(e) => setNewExpenseDesc(e.target.value)}
                      className="border border-gray-300 rounded-md p-1.5 text-xs outline-none bg-white flex-1 font-medium"
                    />
                    <button
                      type="button"
                      onClick={handleAddExpenseLocal}
                      className="bg-slate-800 hover:bg-slate-700 text-white text-xs px-2.5 rounded-md font-bold transition flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end space-x-2 mt-6">
              <button
                onClick={() => setEditingTrip(null)}
                className="px-4 py-2 text-xs bg-gray-100 text-gray-600 font-semibold rounded-lg hover:bg-gray-200 transition"
              >
                Ghairi
              </button>
              <button
                onClick={saveTripEdit}
                disabled={saving}
                className="px-4 py-2 text-xs bg-emerald-600 text-white font-bold rounded-lg hover:bg-emerald-700 transition flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />{" "}
                {saving ? "Inahifadhi..." : "Hifadhi Mabadiliko"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIST YA TRIP CARDS (YENYE PAGINATION) */}
      {filteredTrips.length === 0 ? (
        <div className="bg-white text-center p-12 rounded-xl border border-gray-200 shadow-sm">
          <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 font-medium">
            Hakuna safari zilizopatikana kwenye mfumo kwa vigezo hivi.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Hapa tunasoma currentTrips pekee (Zile 10 za ukurasa uliopo) */}
          {currentTrips.map((trip) => {
            const { revenue, fuelCost, otherExp, netProfit } =
              calculateTripSummary(trip.trip_legs, trip.trip_expenses);
            const isExpanded = expandedTripId === trip.id;
            const canEdit = trip.edit_count === 0;

            return (
              <div
                key={trip.id}
                onClick={() => toggleExpand(trip.id)}
                className={`bg-white rounded-xl shadow-sm border transition-all duration-200 cursor-pointer ${
                  isExpanded
                    ? "border-emerald-500 ring-1 ring-emerald-500/30 shadow-md"
                    : "border-gray-200 hover:border-gray-300"
                }`}
              >
                {/* HEADER YA KADI */}
                <div className="px-6 py-4 flex flex-wrap justify-between items-center gap-4 select-none">
                  <div className="flex items-center space-x-3">
                    <span className="bg-slate-900 text-white text-xs font-black px-2.5 py-1 rounded-md tracking-wider">
                      {trip.trip_code}
                    </span>
                    <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
                      {trip.trip_type}
                    </span>
                    <div className="flex items-center text-xs text-slate-500 font-medium">
                      <Calendar className="w-3.5 h-3.5 mr-1 text-gray-400" />
                      {trip.trip_date}
                    </div>
                  </div>

                  <div className="flex items-center space-x-4">
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-slate-400 uppercase">
                        Net Profit
                      </p>
                      <p
                        className={`text-sm font-black ${netProfit >= 0 ? "text-emerald-600" : "text-rose-600"}`}
                      >
                        TSh {netProfit.toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center space-x-1.5">
                      <button
                        onClick={(e) => shareToOfficeEmail(trip, e)}
                        className="p-2 bg-slate-50 hover:bg-blue-50 text-slate-400 hover:text-blue-600 rounded-lg border border-gray-100 transition shadow-sm"
                        title="Copy Report and Open Email"
                      >
                        <Mail className="w-3.5 h-3.5" />
                      </button>

                      {canEdit ? (
                        <button
                          onClick={(e) => startEdit(trip, e)}
                          className="p-2 bg-slate-50 hover:bg-emerald-50 text-slate-400 hover:text-emerald-600 rounded-lg border border-gray-100 transition shadow-sm"
                          title="Edit information (Only once)"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="p-1 text-[10px] font-bold bg-gray-100 text-gray-400 border border-gray-200 rounded-md select-none">
                          Locked 🔐
                        </span>
                      )}
                    </div>

                    <div className="text-slate-400">
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </div>
                  </div>
                </div>

                {/* MUHTASARI WA GARI & DEREVA */}
                <div className="px-6 pb-4 grid grid-cols-2 md:grid-cols-3 gap-4 text-xs font-semibold text-slate-600 border-b border-gray-50">
                  <div className="flex items-center space-x-2">
                    <Truck className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      Gari:{" "}
                      <span className="text-slate-900 font-bold">
                        {trip.trucks?.plate_number}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <User className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      Dereva:{" "}
                      <span className="text-slate-900 font-bold">
                        {trip.drivers?.full_name}
                      </span>
                    </span>
                  </div>
                </div>

                {/* EXTENDED ACCORDION DETAILS */}
                {isExpanded && (
                  <div className="p-6 bg-slate-50/50 border-t border-gray-100 space-y-6">
                    <div className="space-y-2">
                      <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Mchanganuo wa Njia na Mizigo (Legs)
                      </h4>
                      <div className="grid grid-cols-1 gap-3">
                        {trip.trip_legs.map((leg, idx) => (
                          <div
                            key={idx}
                            className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 text-xs"
                          >
                            <div className="space-y-1">
                              <p className="text-slate-400 font-medium">
                                Njia (Leg {idx + 1})
                              </p>
                              <div className="flex items-center space-x-2 font-bold text-slate-800">
                                <span>{leg.origin}</span>
                                <ArrowRight className="w-3 h-3 text-gray-400" />
                                <span>{leg.destination}</span>
                                <span
                                  className={`ml-2 text-[10px] font-black px-1.5 py-0.5 rounded ${leg.leg_status === "Loaded" ? "bg-emerald-100 text-emerald-800" : "bg-blue-100 text-blue-800"}`}
                                >
                                  {leg.leg_status}
                                </span>
                              </div>
                              <p className="text-slate-500 text-sm mt-1">
                                Mteja: {leg.customer_name || "N/A"} | Mzigo:{" "}
                                {leg.cargo_type || "N/A"}
                              </p>
                            </div>

                            <div className="space-y-1">
                              <p className="text-slate-400 font-medium">
                                Mapato na Vipimo
                              </p>
                              <p className="font-bold text-slate-800">
                                Uzito:{" "}
                                <span className="font-black text-slate-900">
                                  {leg.weight_tons}
                                </span>{" "}
                                Tani
                              </p>
                              <p className="font-semibold text-slate-600">
                                Bei: TSh{" "}
                                {Number(leg.price_per_ton).toLocaleString()} /
                                Ton
                              </p>
                              <p className="font-black text-emerald-600">
                                Revenue: TSh{" "}
                                {Number(leg.revenue).toLocaleString()}
                              </p>
                            </div>

                            <div className="space-y-1 bg-slate-50/60 p-2.5 rounded-lg border border-gray-100">
                              <p className="text-slate-400 font-medium">
                                Matumizi ya Mafuta
                              </p>
                              <p className="font-semibold text-slate-700">
                                Umbali: {leg.distance_km} KM
                              </p>
                              <p className="font-semibold text-slate-700">
                                Kadirio:{" "}
                                {Number(leg.calculated_fuel_liters).toFixed(1)}{" "}
                                Lita
                              </p>
                              <p className="font-bold text-rose-600">
                                Gharama: TSh{" "}
                                {Number(
                                  leg.calculated_fuel_cost,
                                ).toLocaleString()}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        Mchanganuo wa Gharama za Njiani
                      </h4>
                      {trip.trip_expenses.length === 0 ? (
                        <p className="text-xs text-gray-400 italic bg-white p-3 rounded-lg border border-dashed text-center">
                          Hakuna gharama za ziada zilizorekodiwa.
                        </p>
                      ) : (
                        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden divide-y divide-gray-100">
                          {trip.trip_expenses.map((exp, eIdx) => (
                            <div
                              key={eIdx}
                              className="p-3 flex justify-between items-center text-xs"
                            >
                              <div>
                                <p className="font-bold text-slate-800">
                                  {exp.category}
                                </p>
                                {exp.description && (
                                  <p className="text-slate-400 text-[11px] font-medium mt-0.5">
                                    {exp.description}
                                  </p>
                                )}
                              </div>
                              <span className="font-black text-rose-600">
                                TSh {Number(exp.amount).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* BASEMENT FINANCIALS */}
                <div className="bg-slate-900 text-slate-400 px-6 py-3 text-[11px] grid grid-cols-3 gap-4 border-t border-slate-800 text-center font-bold rounded-b-xl">
                  <div>
                    Revenue:{" "}
                    <span className="text-emerald-400 font-black">
                      TSh {revenue.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    Fuel Cost:{" "}
                    <span className="text-rose-400 font-black">
                      TSh {fuelCost.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    Other Exp:{" "}
                    <span className="text-rose-400 font-black">
                      TSh {otherExp.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}

          {/* VITUFE VYA PAGINATION CONTROL PANEL (KALE CHINI) */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-gray-200 pt-4 mt-4 bg-white p-4 rounded-xl shadow-sm">
              <span className="text-[11px] font-bold text-slate-400">
                Ukurasa {currentPage} kati ya {totalPages} (Jumla:{" "}
                {filteredTrips.length} Safari)
              </span>

              <div className="flex items-center space-x-2">
                <button
                  disabled={currentPage === 1}
                  onClick={() => {
                    setCurrentPage((prev) => Math.max(prev - 1, 1));
                    setExpandedTripId(null); // Funga kadi iliyofunguliwa kurasa ikibadilika
                  }}
                  className="p-1.5 rounded-lg border border-gray-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent transition-all"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {/* Kizazi cha namba za kurasa */}
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                  (pageNum) => (
                    <button
                      key={pageNum}
                      onClick={() => {
                        setCurrentPage(pageNum);
                        setExpandedTripId(null);
                      }}
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg transition-all ${
                        currentPage === pageNum
                          ? "bg-emerald-600 text-white shadow-sm"
                          : "text-slate-500 border border-transparent hover:border-gray-200 hover:bg-slate-50"
                      }`}
                    >
                      {pageNum}
                    </button>
                  ),
                )}

                <button
                  disabled={currentPage === totalPages}
                  onClick={() => {
                    setCurrentPage((prev) => Math.min(prev + 1, totalPages));
                    setExpandedTripId(null);
                  }}
                  className="p-1.5 rounded-lg border border-gray-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:hover:bg-transparent transition-all"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
