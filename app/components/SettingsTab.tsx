"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "../../lib/supabase";
import {
  Truck,
  UserPlus,
  Fuel,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
} from "lucide-react";

export default function SettingsTab() {
  // States za Fuel Rates
  const [loadedRate, setLoadedRate] = useState(0.5);
  const [emptyRate, setEmptyRate] = useState(0.3);
  const [isEditingFuel, setIsEditingFuel] = useState(false);
  const [tempLoaded, setTempLoaded] = useState("0.5");
  const [tempEmpty, setTempEmpty] = useState("0.3");

  // States za Magari
  const [trucks, setTrucks] = useState<any[]>([]);
  const [plateNumber, setPlateNumber] = useState("");
  const [model, setModel] = useState("");

  // States za Madereva
  const [drivers, setDrivers] = useState<any[]>([]);
  const [driverName, setDriverName] = useState("");

  // Loading States
  const [loadingTrucks, setLoadingTrucks] = useState(false);
  const [loadingDrivers, setLoadingDrivers] = useState(false);
  const [loadingFuel, setLoadingFuel] = useState(false);

  useEffect(() => {
    fetchFuelRates();
    fetchTrucks();
    fetchDrivers();
  }, []);

  // Fetch Fuel Rates kutoka Database
  const fetchFuelRates = async () => {
    const { data, error } = await supabase.from("fuel_rates").select("*");
    if (!error && data) {
      const loaded = data.find((r) => r.rate_type === "Loaded");
      const empty = data.find((r) => r.rate_type === "Empty");
      if (loaded) {
        setLoadedRate(Number(loaded.rate_value));
        setTempLoaded(loaded.rate_value.toString());
      }
      if (empty) {
        setEmptyRate(Number(empty.rate_value));
        setTempEmpty(empty.rate_value.toString());
      }
    }
  };

  // Kuhifadhi Fuel Rates Mpya kwenye Database
  const handleSaveFuelRates = async () => {
    setLoadingFuel(true);

    const { error: errorLoaded } = await supabase
      .from("fuel_rates")
      .update({ rate_value: parseFloat(tempLoaded) })
      .eq("rate_type", "Loaded");

    const { error: errorEmpty } = await supabase
      .from("fuel_rates")
      .update({ rate_value: parseFloat(tempEmpty) })
      .eq("rate_type", "Empty");

    setLoadingFuel(false);
    if (!errorLoaded && !errorEmpty) {
      setLoadedRate(parseFloat(tempLoaded));
      setEmptyRate(parseFloat(tempEmpty));
      setIsEditingFuel(false);
    } else {
      alert("Kuna tatizo limejitokeza wakati wa kuhifadhi!");
    }
  };

  const fetchTrucks = async () => {
    const { data, error } = await supabase
      .from("trucks")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) setTrucks(data);
  };

  const fetchDrivers = async () => {
    const { data, error } = await supabase
      .from("drivers")
      .select("*")
      .order("created_at", { ascending: false });
    if (!error && data) setDrivers(data);
  };

  const handleAddTruck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!plateNumber || !model) return;
    setLoadingTrucks(true);
    const { error } = await supabase
      .from("trucks")
      .insert([{ plate_number: plateNumber.toUpperCase(), model }]);
    setLoadingTrucks(false);
    if (!error) {
      setPlateNumber("");
      setModel("");
      fetchTrucks();
    } else {
      alert("Gari hili limeshasajiliwa tayari!");
    }
  };

  const handleAddDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driverName) return;
    setLoadingDrivers(true);
    const { error } = await supabase
      .from("drivers")
      .insert([{ full_name: driverName }]);
    setLoadingDrivers(false);
    if (!error) {
      setDriverName("");
      fetchDrivers();
    }
  };

  const handleDeleteTruck = async (id: number, currentStatus: boolean) => {
    const confirmDelete = window.confirm(
      "Je, una uhakika unataka kuondoa/kuzima gari hili?",
    );
    if (!confirmDelete) return;
    const { error } = await supabase.from("trucks").delete().eq("id", id);
    if (error) {
      await supabase
        .from("trucks")
        .update({ is_active: !currentStatus })
        .eq("id", id);
      alert(
        "Gari hili lina historia ya safari kwenye mfumo. Hali yake imebadilishwa kuwa Inactive.",
      );
    }
    fetchTrucks();
  };

  const handleDeleteDriver = async (id: number, currentStatus: boolean) => {
    const confirmDelete = window.confirm(
      "Je, una uhakika unataka kuondoa/kuzima dereva huyu?",
    );
    if (!confirmDelete) return;
    const { error } = await supabase.from("drivers").delete().eq("id", id);
    if (error) {
      await supabase
        .from("drivers")
        .update({ is_active: !currentStatus })
        .eq("id", id);
      alert(
        "Dereva huyu ana historia ya safari kwenye mfumo. Hali yake imebadilishwa kuwa Inactive.",
      );
    }
    fetchDrivers();
  };

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* 1. DYNAMIC FUEL RATES SECTION */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
        <div className="flex justify-between items-center mb-4 border-b pb-3 border-gray-100">
          <div className="flex items-center space-x-3">
            <Fuel className="text-emerald-600 w-6 h-6" />
            <h2 className="text-lg font-bold text-slate-800">
              Fuel Consumption Rates
            </h2>
          </div>

          {!isEditingFuel ? (
            <button
              onClick={() => setIsEditingFuel(true)}
              className="flex items-center space-x-1 text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg transition"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Badilisha Rates</span>
            </button>
          ) : (
            <div className="flex items-center space-x-2">
              <button
                onClick={handleSaveFuelRates}
                disabled={loadingFuel}
                className="flex items-center space-x-1 text-sm bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg transition"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{loadingFuel ? "Inahifadhi..." : "Hifadhi"}</span>
              </button>
              <button
                onClick={() => {
                  setIsEditingFuel(false);
                  setTempLoaded(loadedRate.toString());
                  setTempEmpty(emptyRate.toString());
                }}
                className="flex items-center space-x-1 text-sm bg-gray-100 hover:bg-gray-200 text-gray-600 px-3 py-1.5 rounded-lg transition"
              >
                <X className="w-3.5 h-3.5" />
                <span>Ghairi</span>
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-emerald-50/50 border border-emerald-100 p-4 rounded-xl flex justify-between items-center">
            <div>
              <p className="text-xs text-emerald-700 font-semibold uppercase tracking-wider">
                Gari Ikiwa na Mzigo (Loaded)
              </p>
              <p className="text-slate-500 text-xs mt-1">
                Lita zinazotumika kwa kila Kilometa moja.
              </p>
            </div>
            {isEditingFuel ? (
              <div className="flex items-center space-x-2">
                <input
                  type="number"
                  step="0.01"
                  value={tempLoaded}
                  onChange={(e) => setTempLoaded(e.target.value)}
                  className="w-20 border border-gray-300 rounded-lg p-2 text-right text-lg font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <span className="text-sm font-medium text-gray-500">L/KM</span>
              </div>
            ) : (
              <span className="text-2xl font-black text-emerald-700">
                {loadedRate} L{" "}
                <span className="text-sm font-normal text-slate-500">/ KM</span>
              </span>
            )}
          </div>

          <div className="bg-blue-50/50 border border-blue-100 p-4 rounded-xl flex justify-between items-center">
            <div>
              <p className="text-xs text-blue-700 font-semibold uppercase tracking-wider">
                Gari Ikiwa Tupu (Empty)
              </p>
              <p className="text-slate-500 text-xs mt-1">
                Lita zinazotumika kwa kila Kilometa moja.
              </p>
            </div>
            {isEditingFuel ? (
              <div className="flex items-center space-x-2">
                <input
                  type="number"
                  step="0.01"
                  value={tempEmpty}
                  onChange={(e) => setTempEmpty(e.target.value)}
                  className="w-20 border border-gray-300 rounded-lg p-2 text-right text-lg font-bold text-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-sm font-medium text-gray-500">L/KM</span>
              </div>
            ) : (
              <span className="text-2xl font-black text-blue-700">
                {emptyRate} L{" "}
                <span className="text-sm font-normal text-slate-500">/ KM</span>
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* 2. TRUCK REGISTRATION BOARD */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col h-[500px]">
          <div className="flex items-center space-x-3 mb-4 border-b pb-3 border-gray-100">
            <Truck className="text-emerald-600 w-6 h-6" />
            <h2 className="text-lg font-bold text-slate-800">
              Sajili Gari Jipya (Active Trucks)
            </h2>
          </div>

          <form
            onSubmit={handleAddTruck}
            className="grid grid-cols-2 gap-3 mb-4"
          >
            <input
              type="text"
              placeholder="Plate Number (e.g T 123 ABC)"
              value={plateNumber}
              onChange={(e) => setPlateNumber(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 uppercase"
              required
            />
            <input
              type="text"
              placeholder="Model (e.g Scania G420)"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
            <button
              type="submit"
              disabled={loadingTrucks}
              className="col-span-2 bg-slate-900 text-white text-sm font-medium py-2 rounded-lg hover:bg-slate-800 transition flex items-center justify-center space-x-2"
            >
              <Plus className="w-4 h-4" />
              <span>{loadingTrucks ? "Inahifadhi..." : "Ongeza Gari"}</span>
            </button>
          </form>

          <div className="flex-1 overflow-y-auto border border-gray-100 rounded-lg divide-y divide-gray-100 bg-gray-50/50">
            {trucks.length === 0 ? (
              <p className="text-center text-gray-400 text-xs py-8">
                Hakuna gari lililosajiliwa.
              </p>
            ) : (
              trucks.map((truck) => (
                <div
                  key={truck.id}
                  className="p-3 flex justify-between items-center bg-white hover:bg-gray-50 transition"
                >
                  <div>
                    <p className="font-bold text-sm text-slate-800 tracking-wide">
                      {truck.plate_number}
                    </p>
                    <p className="text-xs text-gray-500">{truck.model}</p>
                  </div>
                  <div className="flex items-center space-x-3">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${
                        truck.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-800"
                      }`}
                    >
                      {truck.is_active ? "Active" : "Inactive"}
                    </span>
                    <button
                      onClick={() =>
                        handleDeleteTruck(truck.id, truck.is_active)
                      }
                      className="text-gray-400 hover:text-red-600 transition p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 3. DRIVER REGISTRATION BOARD */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col h-[500px]">
          <div className="flex items-center space-x-3 mb-4 border-b pb-3 border-gray-100">
            <UserPlus className="text-emerald-600 w-6 h-6" />
            <h2 className="text-lg font-bold text-slate-800">
              Sajili Dereva Mpya
            </h2>
          </div>

          <form
            onSubmit={handleAddDriver}
            className="flex flex-col space-y-3 mb-4"
          >
            <input
              type="text"
              placeholder="Jina Kamili la Dereva"
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              required
            />
            <button
              type="submit"
              disabled={loadingDrivers}
              className="bg-slate-900 text-white text-sm font-medium py-2 rounded-lg hover:bg-slate-800 transition flex items-center justify-center space-x-2"
            >
              <Plus className="w-4 h-4" />
              <span>{loadingDrivers ? "Inahifadhi..." : "Ongeza Dereva"}</span>
            </button>
          </form>

          <div className="flex-1 overflow-y-auto border border-gray-100 rounded-lg divide-y divide-gray-100 bg-gray-50/50">
            {drivers.length === 0 ? (
              <p className="text-center text-gray-400 text-xs py-8">
                Hakuna dereva aliyesajiliwa.
              </p>
            ) : (
              drivers.map((driver) => (
                <div
                  key={driver.id}
                  className="p-3 flex justify-between items-center bg-white hover:bg-gray-50 transition"
                >
                  <p className="font-medium text-sm text-slate-800">
                    {driver.full_name}
                  </p>
                  <div className="flex items-center space-x-3">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ${
                        driver.is_active
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-800"
                      }`}
                    >
                      {driver.is_active ? "Active" : "Inactive"}
                    </span>
                    <button
                      onClick={() =>
                        handleDeleteDriver(driver.id, driver.is_active)
                      }
                      className="text-gray-400 hover:text-red-600 transition p-1"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
