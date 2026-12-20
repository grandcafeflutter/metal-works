"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import SalesInvoices from "../../../components/sales/SalesInvoices";
import ProformaInvoices from "../../../components/sales/ProformaInvoices";
import Customers from "../../../components/sales/Customers";
import { Orders, Products } from "../../../components/sales/SalesDirectories";
import SalesTeamTabbed from "../../../components/sales/SalesTeamTabbed";
import SparePartsSales from "../../../components/sales/SparePartsSales";
import SalesReturns from "../../../components/sales/SalesReturns";
import { createSupabaseBrowserClient } from "../../../lib/supabase/client";
import {
  LayoutDashboard,
  ClipboardList,
  Package,
  FileText,
  FileCheck,
  Users,
  Wallet,
  ChartNoAxesCombined,
  Search,
  Bell,
  ChevronRight,
  ChevronLeft,
  ArrowUpRight,
  TrendingUp,
  IndianRupee,
  Receipt,
  Clock,
  Menu,
  X,
  Plus,
  Download,
  CalendarDays,
  Activity,
  Bot,
  Factory,
  Mail,
  MessageSquare,
} from "lucide-react";

const navigation = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "products", label: "Products", icon: Package },
  { id: "sales-team", label: "Sales Team", icon: Users },
  { id: "sales-invoice", label: "Product Sales Invoice", icon: FileText },
  { id: "spare-parts-sales", label: "Spare Parts Sales", icon: FileText },
  { id: "sales-return", label: "Sales Return", icon: FileText },
  { id: "proforma-invoice", label: "Proforma Invoice", icon: FileCheck },
  { id: "customers", label: "Customers", icon: Users },
  { id: "payments", label: "Payments", icon: Wallet },
  { id: "sales-reports", label: "Sales Reports", icon: ChartNoAxesCombined },
];

const stats = [
  { label: "Net Sales", value: "â‚¹ 0.00", change: "Sales revenue", icon: IndianRupee, color: "emerald" },
  { label: "Total Invoices", value: "0", change: "Sales invoices", icon: Receipt, color: "blue" },
  { label: "Advance Received", value: "â‚¹ 0.00", change: "Advance collections", icon: Wallet, color: "violet" },
  { label: "Outstanding", value: "â‚¹ 0.00", change: "Balance pending", icon: Clock, color: "amber" },
];

const colorStyles: Record<string, string> = {
  emerald: "bg-emerald-500/10 text-emerald-400",
  blue: "bg-blue-500/10 text-blue-400",
  violet: "bg-violet-500/10 text-violet-400",
  amber: "bg-amber-500/10 text-amber-400",
};

const overviewMoney = (value: number) => `SAR ${new Intl.NumberFormat("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0)}`;
const OVERVIEW_PAGE_SIZE = 1000;
const workspaceMenu = [
  { label: "Sales", icon: TrendingUp, href: "/modules/sales" },
  { label: "Production", icon: Factory },
  { label: "Reports", icon: ChartNoAxesCombined, href: "/modules/reports" },
  { label: "Emails", icon: Mail },
  { label: "Team", icon: Users },
  { label: "Chat GPT", icon: MessageSquare },
  { label: "Claude", icon: Bot },
];

export default function SalesModulePage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [activeMenu, setActiveMenu] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [yearFilter, setYearFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [overviewRows, setOverviewRows] = useState<Array<Record<string, unknown>>>([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState("");
  const [years, setYears] = useState<string[]>([]);
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const months = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"];

  useEffect(() => { const handle = window.setTimeout(() => setYears(Array.from({ length: 10 }, (_, index) => String(new Date().getFullYear() - index))), 0); return () => window.clearTimeout(handle); }, []);

  useEffect(() => {
    let active = true;
    const loadOverview = async () => {
      setOverviewLoading(true);
      const { count, error: countError } = await supabase
        .from("sales_invoice_rows")
        .select("id", { count: "exact", head: true })
        .contains("row_data", { "INVOICE TYPE": "Product" });
      if (countError) {
        if (active) {
          setOverviewError(countError.message);
          setOverviewLoading(false);
        }
        return;
      }
      const offsets = Array.from({ length: Math.ceil((count ?? 0) / OVERVIEW_PAGE_SIZE) }, (_, index) => index * OVERVIEW_PAGE_SIZE);
      const results = await Promise.all(offsets.map((offset) => supabase
        .from("sales_invoice_rows")
        .select("row_data")
        .contains("row_data", { "INVOICE TYPE": "Product" })
        .order("created_at", { ascending: true })
        .range(offset, offset + OVERVIEW_PAGE_SIZE - 1)));
      const failed = results.find((result) => result.error);
      if (failed?.error) {
        if (active) {
          setOverviewError(failed.error.message);
          setOverviewLoading(false);
        }
        return;
      }
      if (active) {
        setOverviewError("");
        setOverviewRows(results.flatMap((result) => (result.data ?? []).map((record) => record.row_data as Record<string, unknown>)));
        setOverviewLoading(false);
      }
    };
    void loadOverview();
    return () => { active = false; };
  }, [supabase]);

  const overview = useMemo(() => {
    const rows = overviewRows.filter((row) => {
      const date = String(row.DATE ?? row.Date ?? "");
      return (yearFilter === "all" || date.startsWith(`${yearFilter}-`)) && (monthFilter === "all" || date.slice(5, 7) === monthFilter);
    });
    const invoices = new Map<string, { net: number; advance: number; date: string; customer: string; salesperson: string }>();
    rows.forEach((row) => {
      const number = String(row["SALES INVOICE"] ?? row["Sales Invoice"] ?? "").trim();
      if (!number) return;
      const current = invoices.get(number) ?? { net: 0, advance: 0, date: String(row.DATE ?? row.Date ?? ""), customer: String(row.CUSTOMER ?? row["Customer name"] ?? ""), salesperson: String(row.SALESPERSON ?? row["SALES PERSON"] ?? row.Salesperson ?? row["Sales Person"] ?? "") };
      current.net += Number(row["NET AMOUNT"] ?? row["Net Amount"]) || 0;
      current.advance += Number(row["ADV AMOUNT"] ?? row["Advance Amount"]) || 0;
      invoices.set(number, current);
    });
    const invoiceRows = [...invoices.entries()].map(([number, value]) => ({ number, ...value, outstanding: Math.max(0, value.net - value.advance) })).sort((a, b) => b.date.localeCompare(a.date));
    return { net: rows.reduce((sum, row) => sum + (Number(row["NET AMOUNT"] ?? row["Net Amount"]) || 0), 0), advance: rows.reduce((sum, row) => sum + (Number(row["ADV AMOUNT"] ?? row["Advance Amount"]) || 0), 0), invoices: invoiceRows, recent: invoiceRows.slice(0, 6) };
  }, [overviewRows, yearFilter, monthFilter]);

  const overviewStats = [
    { label: "Net Sales", value: overviewMoney(overview.net), change: "Product sales revenue", icon: IndianRupee, color: "emerald" },
    { label: "Total Invoices", value: overview.invoices.length.toLocaleString(), change: "Product sales invoices", icon: Receipt, color: "blue" },
    { label: "Advance Received", value: overviewMoney(overview.advance), change: "Product sales collections", icon: Wallet, color: "violet" },
    { label: "Outstanding", value: overviewMoney(overview.invoices.reduce((sum, invoice) => sum + invoice.outstanding, 0)), change: "Balance pending", icon: Clock, color: "amber" },
  ];

  const navigate = (id: string) => {
    setActiveMenu(id);
    setSidebarOpen(false);
  };

  const activeItem = navigation.find((item) => item.id === activeMenu);

  return (
    <div className="min-h-screen bg-[#08130F] text-white">
      <header className="sticky top-0 z-40 flex h-[72px] items-center justify-between border-b border-white/[0.07] bg-[#0B1712]/95 px-4 backdrop-blur-xl md:px-7">
        <button onClick={() => setWorkspaceMenuOpen(true)} className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2.5 text-sm font-medium text-slate-300 transition hover:border-emerald-400/30 hover:bg-emerald-500/[0.08] hover:text-white" aria-label="Open workspace menu">
          <Menu size={19} /> Menu
        </button>
        <div className="hidden max-w-sm flex-1 px-8 md:block"><div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input placeholder="Search sales records..." className="w-full rounded-xl border border-white/[0.08] bg-white/[0.035] py-2.5 pl-10 pr-4 text-sm outline-none placeholder:text-slate-600 focus:border-emerald-500/40" /></div></div>
        <div className="flex items-center gap-2"><div className="hidden items-center gap-2 xl:flex"><select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)} aria-label="Filter by year" className="rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-emerald-500/40"><option value="all">All years</option>{years.map((year) => <option key={year} value={year}>{year}</option>)}</select><select value={monthFilter} onChange={(event) => setMonthFilter(event.target.value)} aria-label="Filter by month" className="rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2.5 text-xs text-slate-300 outline-none focus:border-emerald-500/40"><option value="all">All months</option>{months.map((month) => <option key={month} value={month}>{new Date(2000, Number(month) - 1, 1).toLocaleString("en", { month: "short" })}</option>)}</select></div><button className="relative rounded-xl border border-white/[0.08] bg-white/[0.035] p-2.5 text-slate-400 hover:text-white"><Bell size={18} /><span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-emerald-400" /></button><div className="hidden items-center gap-3 border-l border-white/10 pl-4 sm:flex"><div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-semibold text-emerald-300">A</div><div><p className="text-sm font-medium">Administrator</p><p className="text-[11px] text-slate-500">System Admin</p></div></div></div>
      </header>

      {workspaceMenuOpen && <div className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-sm" onClick={() => setWorkspaceMenuOpen(false)}>
        <section className="absolute left-1/2 top-1/2 flex h-[420px] w-[min(700px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-white/[0.1] bg-[#0b1913] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Workspace menu">
          <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-3"><h2 className="text-sm font-semibold text-white">Menu</h2><button onClick={() => setWorkspaceMenuOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close menu"><X size={18} /></button></div>
          <nav className="grid min-h-0 flex-1 grid-cols-4 content-center gap-2 overflow-y-auto">{workspaceMenu.map((item) => { const Icon = item.icon; return <button key={item.label} onClick={() => { setWorkspaceMenuOpen(false); if (item.href) router.push(item.href); }} className="flex flex-col items-center justify-center gap-3 rounded-xl border border-transparent px-2 py-4 text-center text-base font-semibold text-slate-300 transition hover:border-emerald-400/20 hover:bg-emerald-500/[0.08] hover:text-white"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/[0.05] text-emerald-300"><Icon size={24} /></span><span>{item.label}</span></button>; })}</nav>
        </section>
      </div>}

      <div className="flex min-h-[calc(100vh-72px)]">
        {sidebarOpen && <button aria-label="Close sidebar" onClick={() => setSidebarOpen(false)} className="fixed inset-0 z-40 bg-black/60 lg:hidden" />}
        <aside className={`fixed bottom-0 left-0 top-[72px] z-50 flex w-[260px] flex-col border-r border-white/[0.07] bg-[#0B1913] transition-all duration-300 lg:sticky lg:top-[72px] lg:z-20 lg:h-[calc(100vh-72px)] ${sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"} ${collapsed ? "lg:w-[82px]" : "lg:w-[260px]"}`}>
          <div className="flex items-center justify-between px-5 pb-4 pt-7">{!collapsed && <h2 className="text-sm font-semibold text-white">Sales Module</h2>}<div className="ml-auto flex items-center"><button onClick={() => setSidebarOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-white/5 lg:hidden"><X size={18} /></button><button onClick={() => setCollapsed(!collapsed)} className="hidden rounded-lg p-2 text-slate-500 hover:bg-white/5 lg:block">{collapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}</button></div></div>
          <div className="px-3"><nav className="space-y-1">{navigation.map((item) => { const Icon = item.icon; const active = activeMenu === item.id; return <button key={item.id} title={collapsed ? item.label : undefined} onClick={() => navigate(item.id)} className={`group flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-all duration-200 ${active ? "border border-emerald-400/15 bg-emerald-500/[0.12] text-emerald-300 shadow-[inset_3px_0_0_#34D399]" : "border border-transparent text-slate-400 hover:bg-white/[0.045] hover:text-white"}`}><Icon size={19} className={`shrink-0 ${active ? "text-emerald-400" : "text-slate-500 group-hover:text-slate-300"}`} />{!collapsed && <><span className="flex-1 text-[13px] font-medium">{item.label}</span>{active && <ChevronRight size={15} className="text-emerald-400" />}</>}</button>; })}</nav></div>
          <div className="mt-auto border-t border-white/[0.06] p-4">{!collapsed && <div className="rounded-xl border border-emerald-500/10 bg-emerald-500/[0.05] p-3"><p className="text-xs font-medium text-emerald-300">FactoryOS</p><p className="mt-1 text-[10px] text-slate-500">Sales workspace</p></div>}</div>
        </aside>

        <main className="min-w-0 flex-1 p-3 md:p-4 lg:p-5">
          <div className="mb-7 flex items-center gap-2 text-xs text-slate-500"><span>Modules</span><ChevronRight size={13} /><span className="text-emerald-400">Sales</span>{activeMenu !== "overview" && <><ChevronRight size={13} /><span className="text-slate-300">{activeItem?.label}</span></>}</div>
          {activeMenu === "overview" && <div className="space-y-7">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Sales Overview</h2><p className="mt-2 text-sm text-slate-500">Monitor your sales performance and business activity.</p></div><div className="flex flex-wrap gap-2"><button className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10"><CalendarDays size={16} />All time</button><button onClick={() => navigate("sales-invoice")} className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-[#06150E] transition hover:bg-emerald-400"><Plus size={17} />Sales Invoices</button></div></div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">{overviewStats.map((stat) => { const Icon = stat.icon; return <div key={stat.label} className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5 transition hover:border-emerald-500/20 hover:bg-white/[0.04]"><div className="flex items-center justify-between"><span className="text-sm text-slate-400">{stat.label}</span><div className={`rounded-xl p-2.5 ${colorStyles[stat.color]}`}><Icon size={19} /></div></div><h3 className="mt-5 text-2xl font-semibold tracking-tight">{overviewLoading ? "Loading..." : stat.value}</h3><p className="mt-2 text-xs text-slate-500">{stat.change}</p></div>; })}</div>
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-3"><div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5 xl:col-span-2"><div className="flex items-center justify-between"><div><h3 className="font-semibold">Sales Performance</h3><p className="mt-1 text-xs text-slate-500">Sales trend overview</p></div><TrendingUp size={19} className="text-emerald-400" /></div><div className="flex h-64 flex-col items-center justify-center text-center"><div className="mb-3 rounded-2xl bg-white/[0.04] p-4"><ChartNoAxesCombined size={28} className="text-slate-500" /></div><p className="text-sm font-medium text-slate-300">No sales data available</p><p className="mt-1 text-xs text-slate-500">Import your invoice data to view sales performance.</p></div></div><div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5"><h3 className="font-semibold">Quick Access</h3><p className="mt-1 text-xs text-slate-500">Frequently used sales sections</p><div className="mt-5 space-y-2">{[{ id: "sales-invoice", label: "Sales Invoices", icon: FileText }, { id: "proforma-invoice", label: "Proforma Invoices", icon: FileCheck }, { id: "customers", label: "Customers", icon: Users }, { id: "payments", label: "Payments", icon: Wallet }].map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => navigate(item.id)} className="flex w-full items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] p-3 text-left transition hover:border-emerald-500/20 hover:bg-emerald-500/[0.06]"><Icon size={17} className="text-emerald-400" /><span className="flex-1 text-sm text-slate-300">{item.label}</span><ArrowUpRight size={15} className="text-slate-600" /></button>; })}</div></div></div>
            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5"><div className="flex items-center justify-between"><div><h3 className="font-semibold">Recent Product Sales</h3><p className="mt-1 text-xs text-slate-500">Latest product-sales invoices</p></div><button onClick={() => navigate("sales-invoice")} className="text-xs font-medium text-emerald-400 hover:text-emerald-300">View invoices</button></div>{overviewError ? <p className="mt-6 text-sm text-red-300">Unable to load overview data.</p> : overviewLoading ? <p className="mt-6 text-sm text-slate-500">Loading product sales...</p> : overview.recent.length ? <div className="mt-5 divide-y divide-white/[0.06]">{overview.recent.map((invoice) => <div key={invoice.number} className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="truncate font-medium text-emerald-300">{invoice.number}</p><p className="mt-1 truncate text-xs text-slate-500">{invoice.customer || "Unspecified"}{invoice.salesperson ? ` · ${invoice.salesperson}` : ""}</p></div><p className="whitespace-nowrap text-sm font-medium text-white">{overviewMoney(invoice.net)}</p></div>)}</div> : <div className="flex min-h-36 flex-col items-center justify-center text-center"><Activity size={23} className="mb-3 text-slate-600" /><p className="text-sm text-slate-400">No product sales found</p><p className="mt-1 text-xs text-slate-600">Import product sales invoices to view activity.</p></div>}</div>
          </div>}
          {activeMenu === "sales-invoice" && <SalesInvoices yearFilter={yearFilter} monthFilter={monthFilter} />}
          {activeMenu === "spare-parts-sales" && <SparePartsSales yearFilter={yearFilter} monthFilter={monthFilter} />}{activeMenu === "sales-return" && <SalesReturns yearFilter={yearFilter} monthFilter={monthFilter} />}
          {activeMenu === "proforma-invoice" && <ProformaInvoices />}
          {activeMenu === "customers" && <Customers yearFilter={yearFilter} monthFilter={monthFilter} />}
          {activeMenu === "orders" && <Orders />}
          {activeMenu === "products" && <Products />}
          {activeMenu === "sales-team" && <SalesTeamTabbed />}
          {activeMenu !== "overview" && activeMenu !== "orders" && activeMenu !== "products" && activeMenu !== "sales-team" && activeMenu !== "sales-invoice" && activeMenu !== "spare-parts-sales" && activeMenu !== "proforma-invoice" && activeMenu !== "customers" && <div className="space-y-6"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center"><div><h2 className="text-2xl font-semibold">{activeItem?.label}</h2><p className="mt-2 text-sm text-slate-500">Manage and monitor your {activeItem?.label.toLowerCase()}.</p></div><button className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10"><Download size={16} />Export</button></div><div className="flex min-h-[350px] flex-col items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.025] text-center"><div className="mb-4 rounded-2xl bg-emerald-500/10 p-4 text-emerald-400">{activeItem && (() => { const Icon = activeItem.icon; return <Icon size={30} />; })()}</div><h3 className="text-lg font-semibold">{activeItem?.label}</h3><p className="mt-2 max-w-sm text-sm text-slate-500">This section is ready for development. Its data and management features will be connected in the next steps.</p></div></div>}
        </main>
      </div>
    </div>
  );
}
