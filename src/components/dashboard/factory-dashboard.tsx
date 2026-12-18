"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  Bell,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CircleDollarSign,
  Clock3,
  Download,
  FileText,
  LayoutDashboard,
  Megaphone,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Package,
  Plus,
  Search,
  Settings,
  TrendingUp,
  Users,
  X,
  Zap,
} from "lucide-react";

type ModuleId = "sales" | "marketing" | "products" | "branches" | "reports" | "team";
type Status = "Paid" | "Pending" | "Overdue";

const navigation = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "sales", label: "Sales", icon: TrendingUp },
  { id: "marketing", label: "Marketing", icon: Megaphone },
  { id: "products", label: "Products", icon: Package },
  { id: "branches", label: "Branches", icon: Building2 },
  { id: "reports", label: "Reports", icon: ChartNoAxesCombined },
  { id: "team", label: "Team", icon: Users },
] as const;

const tools = [
  { id: "communication", label: "Communication", icon: MessageSquare },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

const modules: Array<{
  id: ModuleId;
  title: string;
  description: string;
  icon: (typeof navigation)[number]["icon"];
  count: string;
  color: string;
}> = [
  { id: "sales", title: "Sales", description: "Invoices, customers and payments", icon: TrendingUp, count: "1,284 invoices", color: "from-emerald-400 to-green-600" },
  { id: "marketing", title: "Marketing", description: "Campaigns, leads and performance", icon: Megaphone, count: "12 campaigns", color: "from-cyan-400 to-emerald-500" },
  { id: "products", title: "Products", description: "Catalogue, manufacturers and pricing", icon: Package, count: "3,420 products", color: "from-teal-400 to-green-600" },
  { id: "branches", title: "Branches", description: "Factories and branch operations", icon: Building2, count: "8 branches", color: "from-lime-400 to-emerald-600" },
  { id: "reports", title: "Reports", description: "Analytics and business intelligence", icon: ChartNoAxesCombined, count: "24 reports", color: "from-emerald-300 to-teal-600" },
  { id: "team", title: "Team", description: "Employees, roles and permissions", icon: Users, count: "86 members", color: "from-green-400 to-cyan-600" },
];

const salesData: Array<{
  date: string;
  invoice: string;
  customer: string;
  product: string;
  qty: number;
  amount: number;
  branch: string;
  status: Status;
}> = [
  { date: "11 Dec 2026", invoice: "INV-1284", customer: "Al Noor Trading", product: "Industrial Panel X2", qty: 24, amount: 248000, branch: "Riyadh", status: "Paid" },
  { date: "10 Dec 2026", invoice: "INV-1283", customer: "Gulf Equipment Co.", product: "Control Unit 450", qty: 12, amount: 186500, branch: "Dammam", status: "Pending" },
  { date: "10 Dec 2026", invoice: "INV-1282", customer: "Modern Factory LLC", product: "Hydraulic Assembly", qty: 8, amount: 312000, branch: "Jeddah", status: "Overdue" },
  { date: "09 Dec 2026", invoice: "INV-1281", customer: "Al Noor Trading", product: "Safety Sensor Pro", qty: 40, amount: 96000, branch: "Riyadh", status: "Paid" },
  { date: "08 Dec 2026", invoice: "INV-1280", customer: "Prime Industrial", product: "Industrial Panel X2", qty: 16, amount: 165000, branch: "Dammam", status: "Pending" },
];

const stats = [
  { label: "Total Sales", value: "₹48.6L", change: "+12.8%", icon: CircleDollarSign, note: "vs last month" },
  { label: "Total Invoices", value: "1,284", change: "+8.4%", icon: FileText, note: "vs last month" },
  { label: "Active Customers", value: "846", change: "+5.2%", icon: Users, note: "vs last month" },
  { label: "Outstanding", value: "₹8.2L", change: "32 pending", icon: Clock3, note: "requires attention" },
];

const activities = [
  { title: "New sales invoice created", detail: "INV-1284 · Riyadh Branch", time: "12 minutes ago" },
  { title: "Product information updated", detail: "Product PR-2048", time: "38 minutes ago" },
  { title: "Marketing campaign published", detail: "Winter Promotion", time: "1 hour ago" },
];

const formatMoney = (amount: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

export default function FactoryDashboard() {
  const [activePage, setActivePage] = useState("overview");
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("All branches");
  const [status, setStatus] = useState("All statuses");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const filteredSales = useMemo(() => salesData.filter((item) => {
    const matchesSearch = [item.invoice, item.customer, item.product, item.branch].join(" ").toLowerCase().includes(search.toLowerCase());
    return matchesSearch && (branch === "All branches" || item.branch === branch) && (status === "All statuses" || item.status === status);
  }), [search, branch, status]);

  const activeModule = modules.find((item) => item.id === activePage);
  const pageTitle = activePage === "overview" ? "Overview" : activeModule?.title || tools.find((item) => item.id === activePage)?.label || "Overview";
  const navigate = (page: string) => { setActivePage(page); setSidebarOpen(false); setSearch(""); };

  return (
    <div className="min-h-screen bg-[#07150F] text-white selection:bg-emerald-400/30">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="ambient ambient-one" /><div className="ambient ambient-two" /><div className="ambient ambient-three" />
      </div>

      {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside className={`sidebar fixed inset-y-0 left-0 z-50 flex w-[255px] flex-col border-r border-white/[0.07] bg-[#0B1D15]/95 px-4 py-6 backdrop-blur-2xl transition-transform duration-300 lg:translate-x-0 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="mb-10 flex items-center justify-between px-2">
          <div className="flex items-center gap-3"><div className="brand-icon"><Zap size={21} /></div><div><h1 className="text-lg font-bold tracking-wide">Factory<span className="text-emerald-400">OS</span></h1><p className="text-[10px] tracking-[2px] text-emerald-100/40">MANAGEMENT PLATFORM</p></div></div>
          <button className="text-white/50 lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><X size={20} /></button>
        </div>
        <p className="sidebar-label">WORKSPACE</p>
        <nav className="space-y-1">{navigation.map((item) => { const Icon = item.icon; const active = activePage === item.id; return <button key={item.id} onClick={() => navigate(item.id)} className={`nav-item ${active ? "nav-active" : ""}`}><Icon size={18} /><span>{item.label}</span>{active && <span className="nav-indicator" />}</button>; })}</nav>
        <p className="sidebar-label mt-9">WORK TOOLS</p>
        <nav className="space-y-1">{tools.map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => navigate(item.id)} className={`nav-item ${activePage === item.id ? "nav-active" : ""}`}><Icon size={18} /><span>{item.label}</span></button>; })}</nav>
        <div className="mt-auto">
          <div className="branch-card"><div className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34D399]" /><span className="text-xs font-semibold">Central Workspace</span></div><p className="mt-2 text-[11px] text-emerald-100/45">All factories connected</p><div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full w-[78%] rounded-full bg-gradient-to-r from-emerald-500 to-teal-300" /></div><p className="mt-2 text-[10px] text-emerald-100/35">Infrastructure status · Demo</p></div>
          <div className="mt-5 flex items-center gap-3 border-t border-white/[0.08] pt-5"><div className="avatar">AM</div><div className="min-w-0 flex-1"><p className="text-xs font-semibold">Admin Manager</p><p className="text-[10px] text-white/40">Super Administrator</p></div><MoreHorizontal size={18} className="text-white/40" /></div>
        </div>
      </aside>

      <main className="relative min-h-screen lg:ml-[255px]">
        <header className="sticky top-0 z-30 flex h-[76px] items-center justify-between border-b border-white/[0.07] bg-[#07150F]/80 px-5 backdrop-blur-2xl md:px-8">
          <div className="flex items-center gap-3"><button className="rounded-lg border border-white/10 p-2 text-white/70 lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={19} /></button><div><p className="text-[10px] text-white/35">WORKSPACE /</p><h2 className="text-sm font-semibold">{pageTitle}</h2></div></div>
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 md:flex"><Building2 size={15} className="text-emerald-400" /><select value={branch} onChange={(e) => setBranch(e.target.value)} className="max-w-[120px] bg-transparent text-xs text-white/80 outline-none"><option className="bg-[#10251C]">All branches</option><option className="bg-[#10251C]">Riyadh</option><option className="bg-[#10251C]">Dammam</option><option className="bg-[#10251C]">Jeddah</option></select><ChevronDown size={13} className="text-white/30" /></div>
            <div className="hidden w-52 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2 xl:flex"><Search size={15} className="text-white/35" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search records..." className="w-full bg-transparent text-xs outline-none placeholder:text-white/30" /><span className="text-[10px] text-white/25">⌘ K</span></div>
            <button className="relative rounded-xl border border-white/10 p-2.5 text-white/65 transition hover:border-emerald-400/40 hover:text-emerald-300" aria-label="Notifications"><Bell size={17} /><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" /></button><div className="avatar">AM</div>
          </div>
        </header>

        <div className="mx-auto max-w-[1500px] p-5 md:p-8"><AnimatePresence mode="wait">
          {activePage === "overview" ? <motion.div key="overview" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><div className="mb-2 flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_9px_#34D399]" /><span className="text-[10px] font-bold tracking-[2px] text-emerald-400">FACTORY INTELLIGENCE</span></div><h1 className="text-2xl font-bold tracking-tight md:text-3xl">Welcome back, <span className="gradient-text">Admin.</span></h1><p className="mt-2 text-xs text-white/40 md:text-sm">Here&apos;s your business overview across all branches.</p></div><button className="action-button"><Plus size={16} />Quick action</button></div>
            <div className="mb-8 grid grid-cols-2 gap-3 xl:grid-cols-4">{stats.map((item, index) => { const Icon = item.icon; return <motion.div key={item.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.08, duration: 0.4 }} whileHover={{ y: -5 }} className="glass-card group p-4 md:p-5"><div className="flex items-center justify-between"><p className="text-[11px] text-white/45">{item.label}</p><div className="icon-tile"><Icon size={17} /></div></div><h2 className="mt-4 text-xl font-bold tracking-tight md:text-2xl">{item.value}</h2><div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]"><span className="text-emerald-400">{item.change}</span><span className="text-white/30">{item.note}</span></div></motion.div>; })}</div>
            <div className="mb-5 flex items-end justify-between"><div><h2 className="text-base font-semibold">Your modules</h2><p className="mt-1 text-[11px] text-white/35">Select a workspace to manage operations.</p></div><span className="text-[10px] text-emerald-400">06 MODULES</span></div>
            <div className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{modules.map((module, index) => { const Icon = module.icon; return <motion.button key={module.id} onClick={() => navigate(module.id)} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.07 }} whileHover={{ y: -5, scale: 1.01 }} whileTap={{ scale: 0.98 }} className="module-card group text-left"><div className="flex items-start justify-between"><div className={`module-icon bg-gradient-to-br ${module.color}`}><Icon size={21} /></div><ArrowUpRight size={17} className="text-white/25 transition group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-emerald-300" /></div><h3 className="mt-5 text-sm font-semibold">{module.title}</h3><p className="mt-1 text-[11px] text-white/40">{module.description}</p><div className="mt-5 flex items-center justify-between border-t border-white/[0.07] pt-3"><span className="text-[10px] text-white/35">{module.count}</span><span className="text-[10px] font-semibold text-emerald-400">Open module →</span></div></motion.button>; })}</div>
            <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]"><div className="glass-card overflow-hidden"><div className="flex items-center justify-between border-b border-white/[0.07] p-5"><div><h3 className="text-sm font-semibold">Sales performance</h3><p className="mt-1 text-[10px] text-white/35">Monthly revenue overview · Demo data</p></div><CalendarDays size={17} className="text-emerald-400" /></div><div className="flex h-[190px] items-end justify-between gap-3 px-5 pb-5 pt-8">{[45, 65, 52, 78, 66, 94].map((height, index) => <div key={index} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><motion.div initial={{ height: 0 }} animate={{ height: `${height}%` }} transition={{ duration: 0.8, delay: index * 0.1 }} className={`w-full max-w-12 rounded-t-lg ${index === 5 ? "bg-gradient-to-t from-emerald-700 to-emerald-300 shadow-[0_0_20px_rgba(52,211,153,.2)]" : "bg-gradient-to-t from-emerald-950 to-emerald-500/60"}`} /><span className="text-[10px] text-white/35">{["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][index]}</span></div>)}</div></div>
              <div className="glass-card"><div className="flex items-center justify-between border-b border-white/[0.07] p-5"><div><h3 className="text-sm font-semibold">Recent activity</h3><p className="mt-1 text-[10px] text-white/35">Latest workspace updates</p></div><Activity size={17} className="text-emerald-400" /></div><div className="p-5">{activities.map((activity, index) => <div key={activity.title} className="relative flex gap-3 pb-5 last:pb-0">{index !== activities.length - 1 && <div className="absolute bottom-0 left-[5px] top-3 w-px bg-emerald-400/20" />}<span className="relative mt-1.5 h-3 w-3 shrink-0 rounded-full border-2 border-emerald-400 bg-[#10251C] shadow-[0_0_10px_rgba(52,211,153,.4)]" /><div><p className="text-xs font-medium">{activity.title}</p><p className="mt-1 text-[10px] text-white/35">{activity.detail}</p><p className="mt-1 text-[9px] text-emerald-400/70">{activity.time}</p></div></div>)}</div></div>
            </div>
          </motion.div> : activePage === "sales" ? <motion.div key="sales" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-bold tracking-[2px] text-emerald-400">MODULE / SALES</p><h1 className="mt-2 text-2xl font-bold">Sales management</h1><p className="mt-2 text-xs text-white/40">Manage invoices, customers and sales performance.</p></div><button className="action-button"><Plus size={16} />Create invoice</button></div>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">{stats.map((item) => <div key={item.label} className="glass-card p-4"><p className="text-[11px] text-white/45">{item.label}</p><p className="mt-3 text-xl font-bold">{item.value}</p><p className="mt-2 text-[10px] text-emerald-400">{item.change}</p></div>)}</div>
            <div className="glass-card overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-5"><div><h2 className="text-sm font-semibold">Sales invoices</h2><p className="mt-1 text-[10px] text-white/35">Search and filter invoice records · Demo data</p></div><button className="secondary-button"><Download size={14} />Export</button></div><div className="flex flex-wrap gap-2 p-4"><div className="flex min-w-[190px] flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-3 py-2"><Search size={14} className="text-white/35" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice, customer, product..." className="w-full bg-transparent text-xs outline-none placeholder:text-white/30" /></div><select value={branch} onChange={(e) => setBranch(e.target.value)} className="filter-select"><option>All branches</option><option>Riyadh</option><option>Dammam</option><option>Jeddah</option></select><select value={status} onChange={(e) => setStatus(e.target.value)} className="filter-select"><option>All statuses</option><option>Paid</option><option>Pending</option><option>Overdue</option></select></div><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left"><thead className="bg-white/[0.025] text-[9px] uppercase tracking-wider text-white/35"><tr>{["Date", "Invoice", "Customer", "Product", "Qty", "Net amount", "Branch", "Status"].map((heading) => <th key={heading} className="px-4 py-3 font-medium">{heading}</th>)}</tr></thead><tbody>{filteredSales.map((item) => <tr key={item.invoice} className="border-t border-white/[0.055] text-xs transition hover:bg-emerald-400/[0.035]"><td className="px-4 py-4 text-white/45">{item.date}</td><td className="px-4 py-4 font-semibold text-emerald-300">{item.invoice}</td><td className="px-4 py-4 font-medium">{item.customer}</td><td className="px-4 py-4 text-white/55">{item.product}</td><td className="px-4 py-4">{item.qty}</td><td className="px-4 py-4 font-semibold">{formatMoney(item.amount)}</td><td className="px-4 py-4 text-white/55">{item.branch}</td><td className="px-4 py-4"><span className={`status-pill ${item.status === "Paid" ? "status-paid" : item.status === "Pending" ? "status-pending" : "status-overdue"}`}>{item.status}</span></td></tr>)}</tbody></table>{filteredSales.length === 0 && <div className="p-12 text-center text-xs text-white/40">No matching invoices found.</div>}</div><div className="border-t border-white/[0.07] p-4 text-[10px] text-white/35">Showing {filteredSales.length} sample records. Live database integration comes next.</div></div>
          </motion.div> : <motion.div key={activePage} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="glass-card flex min-h-[400px] flex-col items-center justify-center p-8 text-center"><div className="module-icon mb-5">{activeModule ? (() => { const Icon = activeModule.icon; return <Icon size={25} />; })() : <Settings size={25} />}</div><h1 className="text-2xl font-bold">{pageTitle}</h1><p className="mt-3 max-w-md text-sm text-white/40">The {pageTitle} workspace is ready for development. We will implement its database, dashboard, data tables and operations in the next development stages.</p><button onClick={() => navigate("overview")} className="action-button mt-7">Back to overview</button></motion.div>}
        </AnimatePresence><footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-5 text-[10px] text-white/25"><span>FactoryOS · Factory Management Platform</span><span>Frontend prototype · Sample data</span></footer></div>
      </main>
    </div>
  );
}
