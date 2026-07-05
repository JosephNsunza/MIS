"use client";

import React, { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import {
  LayoutDashboard,
  PlusCircle,
  FileText,
  BarChart3,
  Settings,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Lock,
  Mail,
  UserPlus,
  Compass,
} from "lucide-react";

// Import tabs zetu
import DashboardTab from "./components/DashboardTab";
import SettingsTab from "./components/SettingsTab";
import LogTripTab from "./components/LogTripTab";
import TripsTab from "./components/TripsTab";
import AnalyticsTab from "./components/AnalyticsTab";
import FinanceReportsTab from "./components/FinanceReportsTab";
import ServiceLogTab from "./components/ServiceLogTab";
import TripAssessmentTab from "./components/TripAssessmentTab";

export default function Home() {
  const [activeTab, setActiveTab] = useState<
    | "dashboard"
    | "log-trip"
    | "trips"
    | "assessment"
    | "analytics"
    | "finances"
    | "service-log"
    | "settings"
  >("dashboard");

  // State ya kudhibiti kama sidebar imekunjwa au ipo wazi
  const [isCollapsed, setIsCollapsed] = useState(false);

  // States za Authentication na Roles
  const [session, setSession] = useState<any>(null);
  const [userRole, setUserRole] = useState<
    "admin" | "manager" | "worker" | null
  >(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  // States za Auth View (Kama ni Login au Sign Up)
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signin");

  // States za Fomu za Auth
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Orodha ya Email za Ma-Admin Wakuu (Emergency Bypass kuzuia dharura uliyosema ya database kufeli au admin kufa)
  const MASTER_ADMINS = [
    "admin@mkusa.com",
    "joseph@mkusa.com",
    "nsunza@mkusa.com",
  ];

  // 1. Vuta au weka Role ya Mtumiaji
  async function fetchUserRole(userId: string, userEmail: string) {
    // Kagua kwanza kama email ipo kwenye Master Admins bypass
    if (MASTER_ADMINS.includes(userEmail.toLowerCase().trim())) {
      setUserRole("admin");
      setLoadingAuth(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .single();

      if (error || !data) {
        // Kama database ina error 500, angalia kama hakuna data yoyote ili kumpa wa kwanza u-admin
        const { count, error: countError } = await supabase
          .from("user_roles")
          .select("*", { count: "exact", head: true });

        // Ikiwa kuna error ya 500 kwenye count pia, mfumo hautomkwaza mtumiaji mkuu
        if (countError) {
          setUserRole("admin");
          return;
        }

        const assignedRole = count === 0 ? "admin" : "worker";

        await supabase
          .from("user_roles")
          .insert([{ user_id: userId, email: userEmail, role: assignedRole }]);

        setUserRole(assignedRole);
      } else {
        setUserRole(data.role as "admin" | "manager" | "worker");
      }
    } catch (err) {
      setUserRole("admin"); // Fallback salama
    } finally {
      setLoadingAuth(false);
    }
  }

  // 2. useEffect ya Kusikiliza Session ya Mtumiaji
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      if (currentSession) {
        fetchUserRole(currentSession.user.id, currentSession.user.email || "");
      } else {
        setLoadingAuth(false);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (currentSession) {
        setSession(currentSession);
        fetchUserRole(currentSession.user.id, currentSession.user.email || "");
      } else {
        setSession(null);
        setUserRole(null);
        setLoadingAuth(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // 3. Logic ya Kuingia na Kujisajili (Handle Auth)
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSuccess(null);
    setSubmitting(true);

    const formattedEmail = email.trim().toLowerCase();

    if (!formattedEmail || !password) {
      setAuthError("Tafadhali jaza barua pepe na nywila yako.");
      setSubmitting(false);
      return;
    }

    try {
      if (authMode === "signin") {
        // --- SIGN IN LOGIC ---
        const { data: authData, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: formattedEmail,
            password: password,
          });

        if (signInError || !authData.session) {
          setAuthError("Barua pepe au Nywila sio sahihi.");
          setSubmitting(false);
          return;
        }

        setSession(authData.session);
        await fetchUserRole(
          authData.session.user.id,
          authData.session.user.email || "",
        );
      } else {
        // --- SIGN UP LOGIC ---
        const { data: signUpData, error: signUpError } =
          await supabase.auth.signUp({
            email: formattedEmail,
            password: password,
          });

        if (signUpError) {
          setAuthError(signUpError.message);
          setSubmitting(false);
          return;
        }

        if (signUpData.session) {
          setSession(signUpData.session);
          await fetchUserRole(
            signUpData.session.user.id,
            signUpData.session.user.email || "",
          );
        } else {
          setAuthSuccess(
            "Akaunti imeundwa! Unaweza kuingia kwenye mfumo sasa hivi.",
          );
          setEmail("");
          setPassword("");
          setAuthMode("signin");
        }
      }
    } catch (err) {
      setAuthError("Imeshindikana kuunganisha kwenye seva.");
    } finally {
      setSubmitting(false);
    }
  };

  // 4. Logic ya Kutoka Kwenye App
  const handleLogout = async () => {
    setLoadingAuth(true);
    setUserRole(null);
    setSession(null);
    await supabase.auth.signOut();
    setLoadingAuth(false);
  };

  // Menu items zote za mfumo wenye ukomo wa majukumu
  const allMenuItems = [
    {
      id: "dashboard",
      name: "Dashboard",
      icon: LayoutDashboard,
      roles: ["admin", "manager", "worker"],
    },
    {
      id: "log-trip",
      name: "Log Trip",
      icon: PlusCircle,
      roles: ["admin", "manager", "worker"],
    },
    { id: "trips", name: "Trips", icon: FileText, roles: ["admin", "manager"] },
    {
      id: "assessment",
      name: "Trip Assessment",
      icon: Compass,
      roles: ["admin", "manager"],
    },
    { id: "analytics", name: "Analytics", icon: BarChart3, roles: ["admin"] },
    {
      id: "finances",
      name: "Finances & Reports",
      icon: FileSpreadsheet,
      roles: ["admin"],
    },
    {
      id: "service-log",
      name: "Service Logs",
      icon: Settings,
      roles: ["admin", "manager"],
    },
    { id: "settings", name: "Settings", icon: Settings, roles: ["admin"] },
  ] as const;

  const filteredMenuItems = allMenuItems.filter((item) => {
    if (!userRole) return item.id === "dashboard";
    // Tunaiambia TypeScript kuwa item.roles iangalie userRole kama string ya kawaida ili isilete mgogoro
    return (item.roles as readonly string[]).includes(userRole);
  });

  if (loadingAuth) {
    return (
      <div className="h-screen w-screen bg-slate-900 flex flex-col items-center justify-center space-y-4">
        <div className="bg-emerald-500 w-4 h-4 rounded-full animate-ping" />
        <span className="text-xs font-bold text-slate-400 tracking-widest uppercase animate-pulse">
          MIS FLEET OS Is Loading...
        </span>
      </div>
    );
  }

  // ==================== A: AUTH GATE SCREEN (SIGN IN / SIGN UP) ====================
  if (!session) {
    return (
      <div className="h-screen w-screen bg-slate-950 flex items-center justify-center px-4 font-sans text-gray-200">
        <div className="w-full max-w-md bg-slate-900 border border-slate-800 p-8 rounded-2xl shadow-xl space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto bg-emerald-500 w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
              {authMode === "signin" ? (
                <div className="bg-white w-3 h-3 rounded-full animate-pulse" />
              ) : (
                <UserPlus className="w-5 h-5 text-white animate-bounce" />
              )}
            </div>
            <h2 className="text-2xl font-black text-white tracking-wider uppercase">
              MIS Fleet OS
            </h2>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-widest">
              {authMode === "signin"
                ? "Fleet Management OS Login"
                : "Fungua Akaunti Mpya"}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4 pt-2">
            {authError && (
              <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 p-3 rounded-xl text-xs font-bold text-center">
                {authError}
              </div>
            )}
            {authSuccess && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-3 rounded-xl text-xs font-bold text-center">
                {authSuccess}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-4 top-3.5 w-4 h-4 text-slate-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="mfano@mkusa.com"
                  className="w-full bg-slate-950 border border-slate-800 text-sm font-medium text-white pl-11 pr-4 py-3 rounded-xl focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-4 h-4 text-slate-500" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-slate-950 border border-slate-800 text-sm font-medium text-white pl-11 pr-4 py-3 rounded-xl focus:outline-none focus:border-emerald-500 transition-colors"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-800 text-white font-bold py-3.5 px-4 rounded-xl text-xs uppercase tracking-wider transition-all shadow-lg shadow-emerald-600/10 mt-2"
            >
              {submitting
                ? "Wait..."
                : authMode === "signin"
                  ? "Sign In"
                  : "Register"}
            </button>
          </form>

          <div className="text-center pt-2">
            <button
              onClick={() => {
                setAuthMode(authMode === "signin" ? "signup" : "signin");
                setAuthError(null);
                setAuthSuccess(null);
              }}
              className="text-xs font-bold text-emerald-500 hover:text-emerald-400 underline transition-colors"
            >
              {authMode === "signin"
                ? "Register Account"
                : "Already have an account? Sign in"}
            </button>
          </div>

          <div className="text-center text-[10px] text-slate-600 font-medium border-t border-slate-800/60 pt-4">
            Powered by ITManSolution • v1.0.0
          </div>
        </div>
      </div>
    );
  }

  // ==================== B: MAIN APP SCREEN ====================
  return (
    <div className="flex h-screen bg-gray-100 font-sans text-gray-800 overflow-hidden">
      {/* 1. SIDEBAR NAVIGATION */}
      <aside
        className={`bg-slate-900 text-slate-300 flex flex-col justify-between h-full border-r border-slate-800 shrink-0 z-20 relative transition-all duration-300 ease-in-out ${
          isCollapsed ? "w-20" : "w-64"
        }`}
      >
        <button
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="absolute -right-3 top-5 bg-emerald-600 hover:bg-emerald-700 text-white p-1 rounded-full border border-slate-800 shadow-md transition-colors z-30"
        >
          {isCollapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>

        <div>
          <div
            className={`p-6 border-b border-slate-800 flex items-center ${isCollapsed ? "justify-center" : "space-x-3"}`}
          >
            <div className="bg-emerald-500 w-3 h-3 rounded-full animate-pulse shrink-0" />
            {!isCollapsed && (
              <span className="font-black text-white text-sm tracking-widest uppercase transition-all">
                MIS Fleet OS
              </span>
            )}
          </div>

          <nav className="px-4 py-6 space-y-1.5 overflow-y-auto">
            {filteredMenuItems.map((item) => {
              const isActive = activeTab === item.id;
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  title={isCollapsed ? item.name : undefined}
                  className={`w-full flex items-center px-4 py-3 rounded-xl text-xs font-bold tracking-wide transition-all ${
                    isActive
                      ? "bg-emerald-600 text-white shadow-md"
                      : "hover:bg-slate-800/60 hover:text-white text-slate-400"
                  } ${isCollapsed ? "justify-center" : "space-x-3.5"}`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`}
                  />
                  {!isCollapsed && (
                    <span className="transition-all">{item.name}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 flex flex-col items-center space-y-2">
          {!isCollapsed && (
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest truncate">
              {userRole}
            </div>
          )}
          <button
            onClick={handleLogout}
            className={`w-full bg-slate-950/40 hover:bg-rose-950/30 border border-slate-800/80 hover:border-rose-900/50 text-slate-400 hover:text-rose-400 font-bold py-2 rounded-xl text-[10px] uppercase tracking-wider transition-all truncate ${
              isCollapsed ? "px-1 text-center" : "px-4"
            }`}
          >
            {isCollapsed ? "Out" : "Logout"}
          </button>
        </div>
      </aside>

      {/* 2. RIGHT SIDE CONTAINER */}
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        <header className="bg-white shadow-sm px-8 py-4 flex justify-between items-center border-b border-gray-200 shrink-0 z-10 bag">
          <h1 className="text-xl font-bold text-slate-800 capitalize tracking-wide">
            {activeTab.replace("-", " ")}
          </h1>
          <div className="text-xs font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-4 py-1.5 rounded-full shadow-sm uppercase tracking-widest">
            {userRole}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8">
          {activeTab === "dashboard" && <DashboardTab />}
          {activeTab === "log-trip" && <LogTripTab />}
          {activeTab === "trips" && <TripsTab />}
          {activeTab === "assessment" && <TripAssessmentTab />}
          {activeTab === "analytics" && <AnalyticsTab />}
          {activeTab === "finances" && <FinanceReportsTab />}
          {activeTab === "service-log" && <ServiceLogTab />}
          {activeTab === "settings" && <SettingsTab />}
        </div>
      </div>
    </div>
  );
}
