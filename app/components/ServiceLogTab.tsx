"use client";

import React, { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import {
  Wrench,
  Truck,
  Calendar,
  Plus,
  Trash2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Check,
  Info,
  DollarSign
} from "lucide-react";

interface ServiceItem {
  id?: number | null;
  category: string;
  specific_issue: string;
  cost: number;
  description: string;
}

interface ServiceLog {
  id: number;
  service_date: string;
  current_odometer: number;
  mechanic_name: string;
  total_cost: number;
  trucks: { id: number; plate_number: string; model: string } | null;
  service_items: ServiceItem[];
}

export default function ServiceLogTab() {
  const [services, setServices] = useState<ServiceLog[]>([]);
  const [trucks, setTrucks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form States
  const [selectedTruckId, setSelectedTruckId] = useState("");
  const [serviceDate, setServiceDate] = useState(new Date().toISOString().split("T")[0]);
  const [currentOdometer, setCurrentOdometer] = useState("");
  const [mechanicName, setMechanicName] = useState("");
  
  // Dynamic Service Items States
  const [localItems, setLocalItems] = useState<ServiceItem[]>([]);
  const [itemCategory, setItemCategory] = useState("");
  const [itemIssue, setItemIssue] = useState("");
  const [itemCost, setItemCost] = useState("");
  const [itemDesc, setItemDesc] = useState("");

  // Accordion & Pagination States
  const [expandedServiceId, setExpandedServiceId] = useState<number | null>(null);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 10;

  // Smart Red Flags State
  const [alerts, setAlerts] = useState<string[]>([]);

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    try {
      setLoading(true);
      
      // Vuta Magari
      const { data: trucksData } = await supabase.from("trucks").select("id, plate_number, model");
      setTrucks(trucksData || []);

      // Vuta Service zote zikiwa zimeunganishwa na vipuri na magari
      const { data: servicesData, error } = await supabase
        .from("vehicle_services")
        .select(`
          id, service_date, current_odometer, mechanic_name, total_cost,
          trucks(id, plate_number, model),
          service_items(id, category, specific_issue, cost, description)
        `)
        .order("service_date", { ascending: false });

      if (error) throw error;

      // Kurekebisha structural type mismatch kwa salama kabisa
      const formattedServices = (servicesData || []).map((s: any) => ({
        ...s,
        trucks: Array.isArray(s.trucks) ? s.trucks[0] || null : s.trucks || null,
        service_items: s.service_items || []
      })) as unknown as ServiceLog[];

      setServices(formattedServices);
      analyzeRecurringIssues(formattedServices);
    } catch (err: any) {
      alert(`Imeshindwa kuvuta data za matengenezo: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // 🚨 SMART LOGIC: Kutafuta shida zinazojirudia (Zaidi ya mara 1 ndani ya data zilizopo)
  const analyzeRecurringIssues = (logs: ServiceLog[]) => {
    const issueTracker: { [key: string]: { count: number; plate: string; issue: string } } = {};
    const generatedAlerts: string[] = [];

    logs.forEach((log) => {
      const plate = log.trucks?.plate_number || "Unknown";
      log.service_items.forEach((item) => {
        const key = `${plate}-${item.specific_issue.toLowerCase().trim()}`;
        if (issueTracker[key]) {
          issueTracker[key].count += 1;
        } else {
          issueTracker[key] = { count: 1, plate, issue: item.specific_issue };
        }
      });
    });

    Object.values(issueTracker).forEach((entry) => {
      if (entry.count >= 2) {
        generatedAlerts.push(
          `🚨 TAHADHARI: Gari ${entry.plate} limeshatafuna au kufanyiwa matengenezo ya "${entry.issue}" mara ${entry.count} hivi karibuni. Kagua kwa umakini suluhisho la kudumu!`
        );
      }
    });

    setAlerts(generatedAlerts);
  };

  const handleAddLocalItem = () => {
    if (!itemCategory || !itemIssue || !itemCost) {
      alert("Tafadhali jaza Aina ya Sehemu, Shida Mahususi na Kiasi cha Fedha!");
      return;
    }

    const newItem: ServiceItem = {
      category: itemCategory,
      specific_issue: itemIssue,
      cost: parseFloat(itemCost) || 0,
      description: itemDesc
    };

    setLocalItems([...localItems, newItem]);
    setItemCategory("");
    setItemIssue("");
    setItemCost("");
    setItemDesc("");
  };

  const handleRemoveLocalItem = (index: number) => {
    const temp = [...localItems];
    temp.splice(index, 1);
    setLocalItems(temp);
  };

  const handleSaveServiceLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTruckId || !currentOdometer || !mechanicName || localItems.length === 0) {
      alert("Hakikisha umejaza taarifa zote na kuongeza angalau kipuri kimoja!");
      return;
    }

    setSubmitting(true);
    try {
      const totalCost = localItems.reduce((sum, item) => sum + item.cost, 0);

      // 1. Ingiza Kwenye Meza Kuu ya Service
      const { data: mainService, error: mainError } = await supabase
        .from("vehicle_services")
        .insert([{
          truck_id: parseInt(selectedTruckId),
          service_date: serviceDate,
          current_odometer: parseFloat(currentOdometer),
          mechanic_name: mechanicName,
          total_cost: totalCost
        }])
        .select()
        .single();

      if (mainError) throw mainError;

      // 2. Weka Mchanganuo wa Vipuri
      const itemsToInsert = localItems.map(item => ({
        service_id: mainService.id,
        category: item.category,
        specific_issue: item.specific_issue,
        cost: item.cost,
        description: item.description
      }));

      const { error: itemsError } = await supabase.from("service_items").insert(itemsToInsert);
      if (itemsError) throw itemsError;

      alert("Taarifa za matengenezo zimehifadhiwa kikamilifu!");
      
      // Kusafisha Form
      setSelectedTruckId("");
      setCurrentOdometer("");
      setMechanicName("");
      setLocalItems([]);
      
      fetchInitialData();
    } catch (err: any) {
      alert(`Imeshindwa kusave service log: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // Pagination Logic
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentServices = services.slice(indexOfFirstItem, indexOfLastItem);
  const totalPages = Math.ceil(services.length / itemsPerPage);

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-12 font-sans">
      {/* HEADER */}
      <div>
        <h2 className="text-xl font-bold text-slate-800 tracking-wide">Service & Workshop Logs</h2>
        <p className="text-slate-500 text-sm">Fuatilia matengenezo ya malori na ugundue shida zinazojirudia karakana.</p>
      </div>

      {/* 🚨 SMART RED FLAGS DISPLAY PANEL */}
      {alerts.length > 0 && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-2 shadow-sm">
          <div className="flex items-center space-x-2 text-rose-800 font-bold text-xs uppercase tracking-wider">
            <AlertTriangle className="w-4 h-4 text-rose-600 animate-bounce" />
            <span>Mifumo Inayohitaji Uamuzi wa Management (Flags):</span>
          </div>
          <div className="text-xs text-rose-700 space-y-1.5 font-medium pl-6">
            {alerts.map((alert, idx) => (
              <p key={idx}>{alert}</p>
            ))}
          </div>
        </div>
      )}

      {/* FORM YA KUINGIZA SERVICE MPYA */}
      <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider mb-4 flex items-center gap-2">
          <Wrench className="w-4 h-4 text-emerald-600" /> Sajili Matengenezo Mapya (Log Service)
        </h3>

        <form onSubmit={handleSaveServiceLog} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Chagua Gari (Truck)</label>
              <select
                value={selectedTruckId}
                onChange={(e) => setSelectedTruckId(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-xs bg-white text-slate-700 font-medium"
              >
                <option value="">-- Chagua --</option>
                {trucks.map(t => (
                  <option key={t.id} value={t.id}>{t.plate_number} ({t.model})</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Tarehe ya Service</label>
              <input
                type="date"
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-xs text-slate-700 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Current Odometer (KM)</label>
              <input
                type="number"
                placeholder="Mfano: 245000"
                value={currentOdometer}
                onChange={(e) => setCurrentOdometer(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-xs text-slate-700 font-medium"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Jina la Karakana / Fundi</label>
              <input
                type="text"
                placeholder="Mfano: Karakana Kuu / Fundi Juma"
                value={mechanicName}
                onChange={(e) => setMechanicName(e.target.value)}
                className="w-full border border-gray-300 rounded-lg p-2.5 text-xs text-slate-700 font-medium"
              />
            </div>
          </div>

          {/* DYNAMIC SUB-ITEMS ADDITION */}
          <div className="bg-slate-50 p-4 rounded-xl border border-gray-200 space-y-3">
            <p className="text-[11px] font-black text-slate-600 uppercase tracking-wide">Mchanganuo wa Vipuri na Kazi:</p>
            
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <select
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value)}
                className="border border-gray-300 rounded-lg p-2 text-xs bg-white text-slate-700 font-medium"
              >
                <option value="">-- Aina ya Mfumo --</option>
                <option value="Engine">Engine</option>
                <option value="Gearbox">Gearbox</option>
                <option value="Brakes">Brakes & Hubs</option>
                <option value="Suspension">Suspension</option>
                <option value="Tyres">Tyres</option>
                <option value="Electrical">Electrical</option>
                <option value="Other">Gharama Nyinginezo</option>
              </select>

              <input
                type="text"
                placeholder="Shida. Mf. Turbo Failure, Pad kubadili"
                value={itemIssue}
                onChange={(e) => setItemIssue(e.target.value)}
                className="border border-gray-300 rounded-lg p-2 text-xs bg-white text-slate-700 font-medium"
              />

              <input
                type="number"
                placeholder="Gharama (TSh)"
                value={itemCost}
                onChange={(e) => setItemCost(e.target.value)}
                className="border border-gray-300 rounded-lg p-2 text-xs bg-white text-slate-700 font-medium"
              />

              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Maelezo (Sio lazima)"
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  className="border border-gray-300 rounded-lg p-2 text-xs bg-white text-slate-700 font-medium flex-1"
                />
                <button
                  type="button"
                  onClick={handleAddLocalItem}
                  className="bg-slate-800 hover:bg-slate-700 text-white px-3 rounded-lg text-xs font-bold transition flex items-center justify-center shadow"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Orodha ya Muda ya Vipuri Vilivyoongezwa kwenye Form */}
            {localItems.length > 0 && (
              <div className="bg-white border rounded-lg divide-y divide-gray-100 text-xs mt-2 overflow-hidden">
                {localItems.map((item, idx) => (
                  <div key={idx} className="p-2.5 flex justify-between items-center">
                    <div>
                      <span className="font-bold text-slate-800">[{item.category}]</span> - <span className="text-slate-600 font-medium">{item.specific_issue}</span>
                      {item.description && <span className="text-gray-400 block text-[10px]">{item.description}</span>}
                    </div>
                    <div className="flex items-center space-x-3">
                      <span className="font-black text-rose-600">TSh {item.cost.toLocaleString()}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveLocalItem(idx)}
                        className="text-gray-400 hover:text-rose-600 transition"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="p-2.5 bg-slate-900 text-white font-black text-right text-[11px]">
                  Jumla ya Gharama Hapa: TSh {localItems.reduce((s, i) => s + i.cost, 0).toLocaleString()}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-800 text-white font-bold text-xs px-6 py-2.5 rounded-lg transition shadow-md flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" /> {submitting ? "Inahifadhi..." : "Hifadhi Ripoti Karakana"}
            </button>
          </div>
        </form>
      </div>

      {/* LEDGER & SERVICE HISTORY SECTION */}
      <div className="space-y-3">
        <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider">Historia ya Matengenezo (Service History Ledger)</h3>
        
        {services.length === 0 ? (
          <div className="bg-white text-center p-12 rounded-xl border border-gray-200 shadow-sm text-slate-500 text-xs font-medium">
            Hakuna kumbukumbu yoyote ya matengenezo iliyosajiliwa bado.
          </div>
        ) : (
          <div className="space-y-3">
            {currentServices.map((log) => {
              const isExpanded = expandedServiceId === log.id;
              return (
                <div
                  key={log.id}
                  onClick={() => setExpandedServiceId(isExpanded ? null : log.id)}
                  className={`bg-white rounded-xl shadow-sm border transition-all duration-200 cursor-pointer ${
                    isExpanded ? "border-emerald-500 ring-1 ring-emerald-500/30" : "border-gray-200 hover:border-gray-300"
                  }`}
                >
                  {/* CARD HEADER */}
                  <div className="px-6 py-4 flex flex-wrap justify-between items-center gap-4 select-none">
                    <div className="flex items-center space-x-3">
                      <span className="bg-slate-900 text-white text-xs font-black px-2.5 py-1 rounded-md tracking-wider">
                        {log.trucks?.plate_number || "N/A"}
                      </span>
                      <div className="flex items-center text-xs text-slate-500 font-semibold">
                        <Calendar className="w-3.5 h-3.5 mr-1 text-gray-400" />
                        {log.service_date}
                      </div>
                      <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md">
                        {log.current_odometer.toLocaleString()} KM
                      </span>
                    </div>

                    <div className="flex items-center space-x-4">
                      <div className="text-right">
                        <p className="text-[10px] font-bold text-slate-400 uppercase">Cost Spent</p>
                        <p className="text-xs font-black text-rose-600">TSh {log.total_cost.toLocaleString()}</p>
                      </div>
                      <div className="text-slate-400">
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </div>
                  </div>

                  {/* ACCORDION ITEMS EXPANSION */}
                  {isExpanded && (
                    <div className="p-6 bg-slate-50/50 border-t border-gray-100 space-y-3">
                      <p className="text-[10px] font-bold text-slate-400 uppercase">Mchanganuo Kamili wa Mafundi na Vipuri:</p>
                      <div className="bg-white border rounded-xl shadow-sm divide-y divide-gray-100 overflow-hidden text-xs font-medium text-slate-700">
                        <div className="p-3 bg-slate-50 text-slate-500 text-[11px] font-bold">
                          Msimamizi wa Kazi: <span className="text-slate-800 font-extrabold">{log.mechanic_name}</span>
                        </div>
                        {log.service_items.map((item, idx) => (
                          <div key={idx} className="p-3 flex justify-between items-center">
                            <div>
                              <span className="font-bold text-slate-900">[{item.category}]</span> - {item.specific_issue}
                              {item.description && <p className="text-slate-400 text-[11px] font-normal mt-0.5">{item.description}</p>}
                            </div>
                            <span className="font-extrabold text-slate-900">TSh {item.cost.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {/* PAGINATION INTERFACE */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-gray-200 pt-4 bg-white p-4 rounded-xl shadow-sm">
                <span className="text-[11px] font-bold text-slate-400">
                  Ukurasa {currentPage} kati ya {totalPages} (Jumla: {services.length} Matengenezo)
                </span>

                <div className="flex items-center space-x-2">
                  <button
                    disabled={currentPage === 1}
                    onClick={() => { setCurrentPage(p => Math.max(p - 1, 1)); setExpandedServiceId(null); }}
                    className="p-1.5 rounded-lg border border-gray-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-all"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      onClick={() => { setCurrentPage(pageNum); setExpandedServiceId(null); }}
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg transition-all ${
                        currentPage === pageNum ? "bg-emerald-600 text-white shadow-sm" : "text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}

                  <button
                    disabled={currentPage === totalPages}
                    onClick={() => { setCurrentPage(p => Math.min(p + 1, totalPages)); setExpandedServiceId(null); }}
                    className="p-1.5 rounded-lg border border-gray-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 transition-all"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}