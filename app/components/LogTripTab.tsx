"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import {
  Plus,
  Trash2,
  Save,
  Calendar,
  Truck,
  MapPin,
  AlertCircle,
  Fuel,
} from "lucide-react";

interface FuelStationEntry {
  station_name: string;
  liters: number;
  price_per_liter: number;
}

interface JourneyLeg {
  loading_date: string;
  leg_status: "Loaded" | "Empty";
  origin: string;
  destination: string;
  customer_name: string;
  cargo_type: string;
  weight_tons: number;
  price_per_ton: number;
  revenue: number;
  advance_paid: number; // IMEONGEZWA HAPA
  distance_km: number;
  base_fuel_price: number; // Bei ya default kama hakuna kituo kilichowekwa
  calculated_fuel_liters: number;
  calculated_fuel_cost: number; // Hii sasa itawakilisha gharama halisi kulingana na vituo au makadirio
  actual_fuel_liters: number; // Jumla ya lita kutoka vituo vyote
  fuel_stations: FuelStationEntry[]; // MULTIPLE STATIONS LOGIC
}

interface Expense {
  category:
    | "Allowances"
    | "Tolls & Transit"
    | "Maintenance & Spares"
    | "Operations"
    | "Fines & Penalties"
    | "Others";
  amount: number;
  description: string;
}

const formatWithCommas = (value: string | number) => {
  if (value === undefined || value === null || value === "") return "";
  const nums = value.toString().replace(/[^0-9.]/g, "");
  const parts = nums.split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return parts.join(".");
};

const cleanCommas = (value: string) => {
  return value.replace(/,/g, "");
};

export default function LogTripTab() {
  const [trucks, setTrucks] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [fuelRates, setFuelRates] = useState({ Loaded: 0.5, Empty: 0.3 });

  const [selectedTruckId, setSelectedTruckId] = useState("");
  const [selectedTruckModel, setSelectedTruckModel] = useState("");
  const [selectedDriverId, setSelectedDriverId] = useState("");
  const [tripType, setTripType] = useState<"One-way" | "Multi-leg">("One-way");
  const [tripDate, setTripDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [loading, setLoading] = useState(false);

  const [legs, setLegs] = useState<JourneyLeg[]>([
    {
      loading_date: new Date().toISOString().split("T")[0],
      leg_status: "Loaded",
      origin: "",
      destination: "",
      customer_name: "",
      cargo_type: "",
      weight_tons: 0,
      price_per_ton: 0,
      revenue: 0,
      advance_paid: 0, // IMEONGEZWA HAPA
      distance_km: 0,
      base_fuel_price: 0,
      calculated_fuel_liters: 0,
      calculated_fuel_cost: 0,
      actual_fuel_liters: 0,
      fuel_stations: [], // Huanza tupu
    },
  ]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      const { data: tData } = await supabase
        .from("trucks")
        .select("*")
        .eq("is_active", true);
      const { data: dData } = await supabase
        .from("drivers")
        .select("*")
        .eq("is_active", true);
      const { data: fData } = await supabase.from("fuel_rates").select("*");

      if (tData) setTrucks(tData);
      if (dData) setDrivers(dData);
      if (fData) {
        const loaded =
          fData.find((r) => r.rate_type === "Loaded")?.rate_value || 0.5;
        const empty =
          fData.find((r) => r.rate_type === "Empty")?.rate_value || 0.3;
        setFuelRates({ Loaded: Number(loaded), Empty: Number(empty) });
      }
    };
    fetchData();
  }, []);

  const handleTruckChange = (truckId: string) => {
    setSelectedTruckId(truckId);
    const truck = trucks.find((t) => t.id === parseInt(truckId));
    setSelectedTruckModel(truck ? truck.model : "");
  };

  const handleTripTypeChange = (type: "One-way" | "Multi-leg") => {
    setTripType(type);
    if (type === "One-way") {
      setLegs([legs[0]]);
    }
  };

  const addLeg = () => {
    setLegs([
      ...legs,
      {
        loading_date: new Date().toISOString().split("T")[0],
        leg_status: "Loaded",
        origin: "",
        destination: "",
        customer_name: "",
        cargo_type: "",
        weight_tons: 0,
        price_per_ton: 0,
        revenue: 0,
        advance_paid: 0, // IMEONGEZWA HAPA
        distance_km: 0,
        base_fuel_price: 0,
        calculated_fuel_liters: 0,
        calculated_fuel_cost: 0,
        actual_fuel_liters: 0,
        fuel_stations: [],
      },
    ]);
  };

  const removeLeg = (index: number) => {
    if (legs.length > 1) {
      setLegs(legs.filter((_, i) => i !== index));
    }
  };

  // RECALCULATE STATION TOTALS FOR A LEG
  const recalculateFuelTotals = (leg: JourneyLeg): JourneyLeg => {
    const hasStations = leg.fuel_stations.length > 0;

    if (hasStations) {
      // 1. Kupata jumla ya lita halisi kutoka vituo vyote
      const totalLiters = leg.fuel_stations.reduce(
        (sum, st) => sum + st.liters,
        0,
      );
      // 2. Kupata gharama halisi kulingana na bei ya kila kituo (Lita * Bei)
      const totalCost = leg.fuel_stations.reduce(
        (sum, st) => sum + st.liters * st.price_per_liter,
        0,
      );

      leg.actual_fuel_liters = totalLiters;
      leg.calculated_fuel_cost = totalCost; // Inabadilika kuwa gharama halisi ya vituo
    } else {
      // Kama hakuna kituo kilichowekwa, inarudi kwenye makadirio ya kawaida ya lori
      leg.actual_fuel_liters = 0;
      leg.calculated_fuel_cost =
        leg.calculated_fuel_liters * leg.base_fuel_price;
    }
    return leg;
  };

  const handleLegChange = (
    index: number,
    field: keyof JourneyLeg,
    value: any,
  ) => {
    let updatedLegs = [...legs];
    let leg = updatedLegs[index];

    if (
      field === "leg_status" ||
      field === "origin" ||
      field === "destination" ||
      field === "customer_name" ||
      field === "cargo_type" ||
      field === "loading_date"
    ) {
      leg[field] = value as never;
    } else {
      leg[field] = parseFloat(value) || (0 as never);
    }

    if (field === "leg_status" && value === "Empty") {
      leg.loading_date = "";
      leg.customer_name = "";
      leg.cargo_type = "";
      leg.weight_tons = 0;
      leg.price_per_ton = 0;
      leg.revenue = 0;
      leg.advance_paid = 0; // IMEONGEZWA HAPA
    } else if (
      field === "leg_status" &&
      value === "Loaded" &&
      !leg.loading_date
    ) {
      leg.loading_date = new Date().toISOString().split("T")[0];
    }

    if (field === "weight_tons" || field === "price_per_ton") {
      leg.revenue = leg.weight_tons * leg.price_per_ton;
    }

    if (field === "distance_km" || field === "leg_status") {
      const currentRate = fuelRates[leg.leg_status];
      leg.calculated_fuel_liters = leg.distance_km * currentRate;
    }

    // Piga hesabu upya za mafuta baada ya mabadiliko ya umbali au bei ya msingi
    updatedLegs[index] = recalculateFuelTotals(leg);
    setLegs(updatedLegs);
  };

  // MULTIPLE FUEL STATIONS ACTIONS
  const addFuelStation = (legIndex: number) => {
    const updatedLegs = [...legs];
    updatedLegs[legIndex].fuel_stations.push({
      station_name: "",
      liters: 0,
      price_per_liter: 0,
    });
    updatedLegs[legIndex] = recalculateFuelTotals(updatedLegs[legIndex]);
    setLegs(updatedLegs);
  };

  const removeFuelStation = (legIndex: number, stationIndex: number) => {
    const updatedLegs = [...legs];
    updatedLegs[legIndex].fuel_stations = updatedLegs[
      legIndex
    ].fuel_stations.filter((_, i) => i !== stationIndex);
    updatedLegs[legIndex] = recalculateFuelTotals(updatedLegs[legIndex]);
    setLegs(updatedLegs);
  };

  const handleStationChange = (
    legIndex: number,
    stationIndex: number,
    field: keyof FuelStationEntry,
    value: any,
  ) => {
    const updatedLegs = [...legs];
    const station = updatedLegs[legIndex].fuel_stations[stationIndex];

    if (field === "station_name") {
      station[field] = value;
    } else {
      station[field] = parseFloat(value) || 0;
    }

    updatedLegs[legIndex] = recalculateFuelTotals(updatedLegs[legIndex]);
    setLegs(updatedLegs);
  };

  const addExpense = () => {
    setExpenses([
      ...expenses,
      { category: "Allowances", amount: 0, description: "" },
    ]);
  };

  const removeExpense = (index: number) => {
    setExpenses(expenses.filter((_, i) => i !== index));
  };

  const handleExpenseChange = (
    index: number,
    field: keyof Expense,
    value: any,
  ) => {
    const updatedExpenses = [...expenses];
    if (field === "amount") {
      updatedExpenses[index][field] = parseFloat(value) || 0;
    } else {
      updatedExpenses[index][field] = value;
    }
    setExpenses(updatedExpenses);
  };

  const totalRevenue = legs.reduce((sum, leg) => sum + leg.revenue, 0);
  const totalFuelCost = legs.reduce(
    (sum, leg) => sum + leg.calculated_fuel_cost,
    0,
  );
  const totalOtherExpenses = expenses.reduce((sum, exp) => sum + exp.amount, 0);
  const estimatedNetProfit =
    totalRevenue - (totalFuelCost + totalOtherExpenses);

  const generateTripCode = async () => {
    // Tunapata code ya mwisho iliyopo
    const { data } = await supabase
      .from("trips")
      .select("trip_code")
      .order("id", { ascending: false }) // Tunataka ya karibuni kabisa
      .limit(1);

    if (data && data.length > 0) {
      const lastCode = data[0].trip_code;
      // Tunatoa namba, tunaongeza 1
      const num = parseInt(lastCode.replace("TR", "")) + 1;
      return `TR${num.toString().padStart(4, "0")}`;
    }
    return "TR0001"; // Kama hakuna data kabisa
  };

  const handleSaveTrip = async () => {
    if (!selectedTruckId || !selectedDriverId) {
      alert("Tafadhali chagua Gari na Dereva kwanza!");
      return;
    }
    setLoading(true);

    try {
      const tripCode = await generateTripCode();

      const { data: tripData, error: tripError } = await supabase
        .from("trips")
        .insert([
          {
            trip_code: tripCode,
            truck_id: parseInt(selectedTruckId),
            driver_id: parseInt(selectedDriverId),
            trip_type: tripType,
            trip_date: tripDate,
          },
        ])
        .select();

      if (tripError) throw tripError;
      const newTripId = tripData[0].id;

      const legsToInsert = legs.map((leg) => ({
        trip_id: newTripId,
        loading_date: leg.loading_date || null,
        leg_status: leg.leg_status,
        origin: leg.origin,
        destination: leg.destination,
        customer_name: leg.customer_name,
        cargo_type: leg.cargo_type,
        weight_tons: leg.weight_tons,
        price_per_ton: leg.price_per_ton,
        revenue: leg.revenue,
        advance_paid: leg.advance_paid, // IMEONGEZWA HAPA KWA SUPABASE
        payment_status:
          leg.advance_paid >= leg.revenue && leg.revenue > 0
            ? "Paid"
            : "Advance Phase", // AUTOMATIC STATUS SETTER
        distance_km: leg.distance_km,
        fuel_price_per_liter: leg.base_fuel_price,
        calculated_fuel_liters: leg.calculated_fuel_liters,
        calculated_fuel_cost: leg.calculated_fuel_cost, // Hii sasa inabeba exact cost kutoka vituoni au makadirio
        actual_fuel_liters: leg.actual_fuel_liters,
      }));

      const { error: legsError } = await supabase
        .from("trip_legs")
        .insert(legsToInsert);
      if (legsError) throw legsError;

      if (expenses.length > 0) {
        const expensesToInsert = expenses.map((exp) => ({
          ...exp,
          trip_id: newTripId,
        }));
        const { error: expError } = await supabase
          .from("trip_expenses")
          .insert(expensesToInsert);
        if (expError) throw expError;
      }

      alert(`Safari ${tripCode} Imerekodiwa Kikamilifu!`);

      setSelectedTruckId("");
      setSelectedTruckModel("");
      setSelectedDriverId("");
      setLegs([
        {
          loading_date: new Date().toISOString().split("T")[0],
          leg_status: "Loaded",
          origin: "",
          destination: "",
          customer_name: "",
          cargo_type: "",
          weight_tons: 0,
          price_per_ton: 0,
          revenue: 0,
          advance_paid: 0, // IMEONGEZWA HAPA
          distance_km: 0,
          base_fuel_price: 0,
          calculated_fuel_liters: 0,
          calculated_fuel_cost: 0,
          actual_fuel_liters: 0,
          fuel_stations: [],
        },
      ]);
      setExpenses([]);
    } catch (err: any) {
      alert(`Imefeli: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12 animate-fadeIn">
      {/* SEHEMU YA 1: TAARIFA ZA SAFARI NA GARI */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-4 flex items-center gap-2">
          <Truck className="w-4 h-4 text-emerald-600" /> 1. Taarifa za Safari na
          Gari
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Tarehe ya Safari (Departure)
            </label>
            <input
              type="date"
              value={tripDate}
              onChange={(e) => setTripDate(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Plate Number
            </label>
            <select
              value={selectedTruckId}
              onChange={(e) => handleTruckChange(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none bg-white"
            >
              <option value="">Chagua Gari</option>
              {trucks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.plate_number}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Model ya Gari
            </label>
            <input
              type="text"
              value={selectedTruckModel}
              disabled
              className="w-full border border-gray-200 bg-gray-50 rounded-lg p-2 text-sm text-gray-500 font-medium"
              placeholder="Auto-populate"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 mb-1">
              Jina la Dereva
            </label>
            <select
              value={selectedDriverId}
              onChange={(e) => setSelectedDriverId(e.target.value)}
              className="w-full border border-gray-300 rounded-lg p-2 text-sm focus:ring-2 focus:ring-emerald-500 outline-none bg-white"
            >
              <option value="">Chagua Dereva</option>
              {drivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex space-x-2 mt-5 bg-gray-100 p-1 rounded-lg w-fit">
          <button
            onClick={() => handleTripTypeChange("One-way")}
            className={`px-4 py-1.5 text-xs font-bold rounded-md transition ${tripType === "One-way" ? "bg-white shadow text-slate-900" : "text-gray-500 hover:text-slate-800"}`}
          >
            One Way Trip
          </button>
          <button
            onClick={() => handleTripTypeChange("Multi-leg")}
            className={`px-4 py-1.5 text-xs font-bold rounded-md transition ${tripType === "Multi-leg" ? "bg-white shadow text-slate-900" : "text-gray-500 hover:text-slate-800"}`}
          >
            Multi Leg Trip
          </button>
        </div>
      </div>

      {/* SEHEMU YA 2: NJIA NA MIZIGO (DYNAMIC LEGS) */}
      <div className="space-y-4">
        <div className="flex justify-between items-center bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" /> 2. Njia na Mizigo{" "}
            {tripType === "Multi-leg" && `(${legs.length} Legs)`}
          </h3>
          {tripType === "Multi-leg" && (
            <button
              onClick={addLeg}
              className="bg-emerald-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg hover:bg-emerald-700 transition flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Ongeza Leg Mpya
            </button>
          )}
        </div>

        {legs.map((leg, legIndex) => {
          const variance =
            leg.actual_fuel_liters > 0
              ? leg.actual_fuel_liters - leg.calculated_fuel_liters
              : 0;
          const hasStations = leg.fuel_stations.length > 0;

          return (
            <div
              key={legIndex}
              className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-6 relative animate-slideUp"
            >
              {tripType === "Multi-leg" && legs.length > 1 && (
                <button
                  onClick={() => removeLeg(legIndex)}
                  className="absolute top-4 right-4 text-gray-400 hover:text-red-600 transition p-1"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}

              <div className="flex items-center justify-between border-b pb-2 border-gray-50">
                <div className="flex items-center space-x-4">
                  <span className="bg-slate-900 text-white font-bold text-xs px-2 py-0.5 rounded">
                    LEG {legIndex + 1}
                  </span>
                  <select
                    value={leg.leg_status}
                    onChange={(e) =>
                      handleLegChange(legIndex, "leg_status", e.target.value)
                    }
                    className="border border-gray-300 rounded-lg px-2 py-0.5 text-xs font-bold outline-none bg-white text-slate-700"
                  >
                    <option value="Loaded">Loaded (Ina Mzigo)</option>
                    <option value="Empty">Empty (Iko Tupu)</option>
                  </select>
                </div>

                {hasStations && variance !== 0 && (
                  <div
                    className={`flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full ${variance > 0 ? "bg-rose-50 text-rose-600 border border-rose-100" : "bg-emerald-50 text-emerald-600 border border-emerald-100"}`}
                  >
                    <AlertCircle className="w-3 h-3" />
                    <span>
                      Variance:{" "}
                      {variance > 0
                        ? `+${variance.toFixed(1)} L (Ziada)`
                        : `${variance.toFixed(1)} L (Ubanaji)`}
                    </span>
                  </div>
                )}
              </div>

              {/* Grid ya njia ya kawaida */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {leg.leg_status === "Loaded" && (
                  <div className="animate-fadeIn">
                    <label className="block text-[11px] font-bold text-slate-500 mb-0.5 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-emerald-600" /> Tarehe
                      ya Kupakia
                    </label>
                    <input
                      type="date"
                      value={leg.loading_date}
                      onChange={(e) =>
                        handleLegChange(
                          legIndex,
                          "loading_date",
                          e.target.value,
                        )
                      }
                      className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-slate-700"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-0.5">
                    Kutoka (Origin)
                  </label>
                  <input
                    type="text"
                    placeholder="Kutoka"
                    value={leg.origin}
                    onChange={(e) =>
                      handleLegChange(legIndex, "origin", e.target.value)
                    }
                    className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-0.5">
                    Kwenda (Destination)
                  </label>
                  <input
                    type="text"
                    placeholder="Kwenda"
                    value={leg.destination}
                    onChange={(e) =>
                      handleLegChange(legIndex, "destination", e.target.value)
                    }
                    className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {leg.leg_status === "Loaded" && (
                  <>
                    <div className="animate-fadeIn">
                      <label className="block text-[11px] font-bold text-gray-500 mb-0.5">
                        Jina la Mteja
                      </label>
                      <input
                        type="text"
                        placeholder="Mteja"
                        value={leg.customer_name}
                        onChange={(e) =>
                          handleLegChange(
                            legIndex,
                            "customer_name",
                            e.target.value,
                          )
                        }
                        className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="animate-fadeIn">
                      <label className="block text-[11px] font-bold text-gray-500 mb-0.5">
                        Aina ya Mzigo
                      </label>
                      <input
                        type="text"
                        placeholder="Mzigo"
                        value={leg.cargo_type}
                        onChange={(e) =>
                          handleLegChange(
                            legIndex,
                            "cargo_type",
                            e.target.value,
                          )
                        }
                        className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="animate-fadeIn">
                      <label className="block text-[11px] font-bold text-gray-500 mb-0.5">
                        Uzito (Tani)
                      </label>
                      <input
                        type="number"
                        placeholder="0"
                        value={leg.weight_tons || ""}
                        onChange={(e) =>
                          handleLegChange(
                            legIndex,
                            "weight_tons",
                            e.target.value,
                          )
                        }
                        className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="animate-fadeIn">
                      <label className="block text-[11px] font-bold text-gray-500 mb-0.5">
                        Bei kwa Tani
                      </label>
                      <input
                        type="text"
                        placeholder="TSh 0"
                        value={formatWithCommas(leg.price_per_ton)}
                        onChange={(e) =>
                          handleLegChange(
                            legIndex,
                            "price_per_ton",
                            cleanCommas(e.target.value),
                          )
                        }
                        className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="animate-fadeIn">
                      <label className="block text-[11px] font-bold text-gray-400 mb-0.5">
                        Mapato (Revenue)
                      </label>
                      <div className="p-2 bg-gray-50 text-slate-700 font-bold text-sm rounded-lg border border-gray-100">
                        TSh {leg.revenue.toLocaleString()}
                      </div>
                    </div>

                    {/* INPUT FIELD MPYA YA ADVANCE PAID */}
                    <div className="animate-fadeIn">
                      <label className="block text-[11px] font-bold text-emerald-700 mb-0.5">
                        Kiasi cha Advance (Advance Paid)
                      </label>
                      <input
                        type="text"
                        placeholder="TSh 0"
                        value={formatWithCommas(leg.advance_paid)}
                        onChange={(e) =>
                          handleLegChange(
                            legIndex,
                            "advance_paid",
                            cleanCommas(e.target.value),
                          )
                        }
                        className="w-full border border-emerald-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500 font-medium text-emerald-900 bg-emerald-50/20"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-gray-500 mb-0.5">
                    Umbali wa Njia (KM)
                  </label>
                  <input
                    type="number"
                    placeholder="0"
                    value={leg.distance_km || ""}
                    onChange={(e) =>
                      handleLegChange(legIndex, "distance_km", e.target.value)
                    }
                    className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-emerald-700 mb-0.5">
                    Lita za Mafuta (Target)
                  </label>
                  <div className="p-2 bg-emerald-50/60 text-emerald-800 font-bold text-sm rounded-lg border border-emerald-100">
                    {leg.calculated_fuel_liters.toFixed(1)} L
                  </div>
                </div>

                {!hasStations && (
                  <div>
                    <label className="block text-[11px] font-bold text-gray-500 mb-0.5">
                      Bei ya Lita ya Msingi
                    </label>
                    <input
                      type="text"
                      placeholder="TSh 0"
                      value={formatWithCommas(leg.base_fuel_price)}
                      onChange={(e) =>
                        handleLegChange(
                          legIndex,
                          "base_fuel_price",
                          cleanCommas(e.target.value),
                        )
                      }
                      className="w-full border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                )}
              </div>

              {/* DYNAMIC SUB-SECTION: MULTIPLE REFUELING STATIONS */}
              <div className="bg-slate-50 p-4 rounded-xl border border-gray-100 space-y-3">
                <div className="flex justify-between items-center border-b pb-2 border-gray-200">
                  <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                    <Fuel className="w-3.5 h-3.5 text-amber-500" /> Vituo Halisi
                    vya Mafuta Alivyoweka Dereva
                  </span>
                  <button
                    onClick={() => addFuelStation(legIndex)}
                    className="text-xs font-bold text-amber-600 border border-amber-400 hover:bg-amber-50 px-2.5 py-1 rounded-md transition flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Ongeza Kituo
                  </button>
                </div>

                {leg.fuel_stations.length === 0 ? (
                  <p className="text-[11px] text-gray-400 italic">
                    Hakuna vituo vilivyowekwa. Mfumo utatumia gharama ya jumla
                    ya makadirio kulingana na bei ya msingi.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {leg.fuel_stations.map((station, stationIndex) => (
                      <div
                        key={stationIndex}
                        className="grid grid-cols-1 md:grid-cols-4 gap-2 items-center bg-white p-2 rounded-lg border border-gray-200 shadow-2xs animate-slideUp"
                      >
                        <input
                          type="text"
                          placeholder="Jina la Kituo / Mkoa (e.g. Total Chalinze)"
                          value={station.station_name}
                          onChange={(e) =>
                            handleStationChange(
                              legIndex,
                              stationIndex,
                              "station_name",
                              e.target.value,
                            )
                          }
                          className="border border-gray-200 rounded-md p-1.5 text-xs outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                        />
                        <input
                          type="number"
                          placeholder="Lita (Liters)"
                          value={station.liters || ""}
                          onChange={(e) =>
                            handleStationChange(
                              legIndex,
                              stationIndex,
                              "liters",
                              e.target.value,
                            )
                          }
                          className="border border-gray-200 rounded-md p-1.5 text-xs outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Bei kwa Lita (Price/L)"
                          value={formatWithCommas(station.price_per_liter)}
                          onChange={(e) =>
                            handleStationChange(
                              legIndex,
                              stationIndex,
                              "price_per_liter",
                              cleanCommas(e.target.value),
                            )
                          }
                          className="border border-gray-200 rounded-md p-1.5 text-xs outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                        />
                        <div className="flex items-center justify-between pl-2">
                          <span className="text-xs font-bold text-slate-600">
                            TSh{" "}
                            {(
                              station.liters * station.price_per_liter
                            ).toLocaleString()}
                          </span>
                          <button
                            onClick={() =>
                              removeFuelStation(legIndex, stationIndex)
                            }
                            className="text-gray-400 hover:text-red-500 transition p-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Live Footprint Summary kwa Leg husika */}
                <div className="flex justify-end gap-6 text-[11px] font-bold text-slate-500 pt-1">
                  <span>
                    Jumla ya Lita Halisi:{" "}
                    <span className="text-slate-800">
                      {leg.actual_fuel_liters.toFixed(1)} L
                    </span>
                  </span>
                  <span>
                    Gharama ya Mafuta ya Leg:{" "}
                    <span className="text-emerald-600">
                      TSh {leg.calculated_fuel_cost.toLocaleString()}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* SEHEMU YA 3: GHARAMA ZA NJIANI */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-4">
        <div className="flex justify-between items-center border-b pb-3 border-gray-100">
          <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
            📂 3. Gharama za Njiani
          </h3>
          <button
            onClick={addExpense}
            className="text-slate-900 border border-slate-900 hover:bg-slate-50 text-xs font-bold px-3 py-1.5 rounded-lg transition flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Ongeza Gharama
          </button>
        </div>

        {expenses.length === 0 ? (
          <p className="text-xs text-gray-400 text-center py-4">
            Hakuna gharama za ziada zilizowekwa bado.
          </p>
        ) : (
          <div className="space-y-2">
            {expenses.map((exp, index) => (
              <div
                key={index}
                className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center bg-gray-50 p-3 rounded-lg border border-gray-100 animate-slideUp"
              >
                <select
                  value={exp.category}
                  onChange={(e) =>
                    handleExpenseChange(index, "category", e.target.value)
                  }
                  className="border border-gray-300 bg-white rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="Allowances">Allowances</option>
                  <option value="Tolls & Transit">
                    Tolls & Transit (Ushuru)
                  </option>
                  <option value="Maintenance & Spares">
                    Maintenance & Spares
                  </option>
                  <option value="Operations">Operations</option>
                  <option value="Fines & Penalties">
                    Fines & Penalties (Faini)
                  </option>
                  <option value="Others">Others (Nyinginezo)</option>
                </select>
                <input
                  type="text"
                  placeholder="Kiasi (Amount)"
                  value={formatWithCommas(exp.amount)}
                  onChange={(e) =>
                    handleExpenseChange(
                      index,
                      "amount",
                      cleanCommas(e.target.value),
                    )
                  }
                  className="border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                />
                <input
                  type="text"
                  placeholder="Maelezo fupi"
                  value={exp.description}
                  onChange={(e) =>
                    handleExpenseChange(index, "description", e.target.value)
                  }
                  className="border border-gray-300 rounded-lg p-2 text-sm outline-none focus:ring-2 focus:ring-emerald-500 bg-white md:col-span-1"
                />
                <button
                  onClick={() => removeExpense(index)}
                  className="text-gray-400 hover:text-red-500 transition w-fit p-2 self-center justify-self-end md:justify-self-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SUMMARY BOARD & SUBMIT ACTION */}
      <div className="bg-slate-900 text-white p-6 rounded-xl shadow-lg flex flex-col md:flex-row justify-between items-center gap-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 w-full md:w-auto">
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400">
              Total Revenue
            </p>
            <p className="text-base font-black text-emerald-400">
              TSh {totalRevenue.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400">
              Total Fuel Cost
            </p>
            <p className="text-base font-black text-red-400">
              TSh {totalFuelCost.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase font-bold text-slate-400">
              Other Expenses
            </p>
            <p className="text-base font-black text-red-400">
              TSh {totalOtherExpenses.toLocaleString()}
            </p>
          </div>
          <div className="border-l border-slate-800 pl-4">
            <p className="text-[10px] uppercase font-bold text-emerald-500">
              Est. Net Profit
            </p>
            <p
              className={`text-base font-black ${estimatedNetProfit >= 0 ? "text-emerald-400" : "text-rose-500"}`}
            >
              TSh {estimatedNetProfit.toLocaleString()}
            </p>
          </div>
        </div>

        <button
          onClick={handleSaveTrip}
          disabled={loading}
          className="w-full md:w-auto bg-emerald-600 hover:bg-emerald-700 font-bold px-6 py-3 rounded-xl transition shadow flex items-center justify-center space-x-2 text-sm shrink-0"
        >
          <Save className="w-4 h-4" />
          <span>{loading ? "Inahifadhi..." : "Hifadhi Safari"}</span>
        </button>
      </div>
    </div>
  );
}
