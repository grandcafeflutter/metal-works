"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, Users, RefreshCw, X, BarChart3, Upload } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Area, AreaChart, BarChart, Bar, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as XLSX from "xlsx";

type SalesRow = {
  DATE: string;
  "SALES INVOICE": string;
  "CUSTOMER CODE": string;
  CUSTOMER: string;
  BRANCH: string;
  "ADV AMOUNT": number;
  "NET AMOUNT": number;
};

type CustomerSummary = {
  code: string;
  name: string;
  branches: string;
  orders: number;
  advance: number;
  netQuoted: number;
};

type CustomerOrder = {
  invoice: string;
  date: string;
  branch: string;
  advance: number;
  netQuoted: number;
};

type CustomerMaster = {
  customer_code: string;
  customer_name: string;
};

const DATABASE_PAGE_SIZE = 1000;

const money = (value: number) =>
  `SAR ${new Intl.NumberFormat("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0)}`;

const formatDate = (date: string) => {
  if (!date) return "—";
  return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).toUpperCase();
};

const formatMonth = (month: string) => {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return month;
  return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" }).toUpperCase();
};

export default function Customers({ yearFilter = "all", monthFilter = "all" }: { yearFilter?: string; monthFilter?: string }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [rows, setRows] = useState<SalesRow[]>([]);
  const [masterCustomers, setMasterCustomers] = useState<CustomerMaster[]>([]);
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);
  const [uploading, setUploading] = useState(false);

  const scopedRows = useMemo(() => rows.filter((row) =>
    (yearFilter === "all" || row.DATE?.slice(0, 4) === yearFilter) &&
    (monthFilter === "all" || row.DATE?.slice(5, 7) === monthFilter)
  ), [rows, yearFilter, monthFilter]);

  const loadCustomers = async () => {
    setLoading(true);
    setError("");
    const loadedRows: SalesRow[] = [];
    let offset = 0;
    while (true) {
      const { data, error: loadError } = await supabase
        .from("sales_invoice_rows")
        .select("row_data")
        .order("created_at", { ascending: true })
        .range(offset, offset + DATABASE_PAGE_SIZE - 1);
      if (loadError) { setError(loadError.message); break; }
      loadedRows.push(...(data ?? []).map((record) => record.row_data as SalesRow));
      if (!data || data.length < DATABASE_PAGE_SIZE) break;
      offset += DATABASE_PAGE_SIZE;
    }
    setRows(loadedRows.filter((row) => row?.CUSTOMER || row?.["CUSTOMER CODE"]));

    const { data: masterData, error: masterError } = await supabase
      .from("customers")
      .select("customer_code, customer_name")
      .order("customer_name", { ascending: true });
    if (masterError) setError(masterError.message);
    setMasterCustomers((masterData ?? []) as CustomerMaster[]);
    setLoading(false);
  };

  useEffect(() => {
    void loadCustomers();
  }, []);

  const customers = useMemo(() => {
    const groups = new Map<string, { code: string; name: string; branches: Set<string>; orders: Set<string>; advance: number; netQuoted: number }>();

    masterCustomers.forEach((customer) => {
      if (!customer.customer_code) return;
      groups.set(customer.customer_code, {
        code: customer.customer_code,
        name: customer.customer_name || "Unspecified",
        branches: new Set<string>(),
        orders: new Set<string>(),
        advance: 0,
        netQuoted: 0,
      });
    });

    scopedRows.forEach((row) => {
      const code = row["CUSTOMER CODE"]?.trim() || row.CUSTOMER?.trim() || "UNSPECIFIED";
      const current = groups.get(code) || {
        code,
        name: row.CUSTOMER?.trim() || "Unspecified",
        branches: new Set<string>(),
        orders: new Set<string>(),
        advance: 0,
        netQuoted: 0,
      };

      if (row.BRANCH) current.branches.add(row.BRANCH);
      if (row["SALES INVOICE"]) current.orders.add(row["SALES INVOICE"]);
      current.advance += Number(row["ADV AMOUNT"]) || 0;
      current.netQuoted += Number(row["NET AMOUNT"]) || 0;
      groups.set(code, current);
    });

    return Array.from(groups.values())
      .map((customer): CustomerSummary => ({
        code: customer.code,
        name: customer.name,
        branches: Array.from(customer.branches).sort().join(", ") || "Unspecified",
        orders: customer.orders.size,
        advance: customer.advance,
        netQuoted: customer.netQuoted,
      }))
      .sort((a, b) => b.netQuoted - a.netQuoted);
  }, [scopedRows, masterCustomers]);

  const filteredCustomers = customers.filter((customer) =>
    (branchFilter === "all" || customer.branches.split(", ").includes(branchFilter)) &&
    `${customer.code} ${customer.name} ${customer.branches}`.toLowerCase().includes(search.toLowerCase().trim())
  );

  const branches = useMemo(
    () => Array.from(new Set(customers.flatMap((customer) => customer.branches.split(", ")))).filter(Boolean).sort(),
    [customers]
  );

  const branchOverview = useMemo(() => {
    const groups = new Map<string, { name: string; advance: number; netQuoted: number }>();
    scopedRows.forEach((row) => {
      const name = row.BRANCH || "Unspecified";
      const current = groups.get(name) || { name, advance: 0, netQuoted: 0 };
      current.advance += Number(row["ADV AMOUNT"]) || 0;
      current.netQuoted += Number(row["NET AMOUNT"]) || 0;
      groups.set(name, current);
    });
    return Array.from(groups.values()).sort((a, b) => b.netQuoted - a.netQuoted);
  }, [scopedRows]);

  const monthlySales = useMemo(() => {
    const months = new Map<string, number>();
    scopedRows.forEach((row) => {
      const month = row.DATE?.slice(0, 7) || "Unknown";
      months.set(month, (months.get(month) || 0) + (Number(row["NET AMOUNT"]) || 0));
    });
    return Array.from(months.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, sales]) => ({ month, sales }));
  }, [scopedRows]);

  const selectedOrders = useMemo<CustomerOrder[]>(() => {
    if (!selectedCustomer) return [];

    const orders = new Map<string, CustomerOrder>();
    scopedRows
      .filter((row) => {
        const code = row["CUSTOMER CODE"]?.trim() || row.CUSTOMER?.trim() || "UNSPECIFIED";
        return code === selectedCustomer.code;
      })
      .forEach((row) => {
        const invoice = row["SALES INVOICE"] || "Unspecified";
        const current = orders.get(invoice) || {
          invoice,
          date: row.DATE || "",
          branch: row.BRANCH || "Unspecified",
          advance: 0,
          netQuoted: 0,
        };
        current.advance += Number(row["ADV AMOUNT"]) || 0;
        current.netQuoted += Number(row["NET AMOUNT"]) || 0;
        orders.set(invoice, current);
      });

    return Array.from(orders.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [scopedRows, selectedCustomer]);

  const uploadCustomers = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!worksheet) throw new Error("The selected workbook has no readable worksheet.");
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: "" });
      const imported = raw.map((row) => ({
        customer_code: String(row["CUSTOMER CODE"] ?? row["Customer Code"] ?? row["Customer code"] ?? "").trim(),
        customer_name: String(row.CUSTOMER ?? row["Customer name"] ?? row["Customer Name"] ?? "").trim(),
      })).filter((customer) => customer.customer_code && customer.customer_name);
      if (!imported.length) throw new Error("No customers found. Include Customer Code and Customer Name columns.");
      const { error: upsertError } = await supabase.from("customers").upsert(imported, { onConflict: "customer_code" });
      if (upsertError) throw upsertError;
      await loadCustomers();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to import customers.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Customers</h2>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search customers..."
              className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-500/40 sm:w-64"
            />
          </div>
          <select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-emerald-500/40">
            <option value="all">All branches</option>
            {branches.map((branch) => <option key={branch} value={branch}>{branch}</option>)}
          </select>
          <button onClick={() => setOverviewOpen(true)} className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2.5 text-sm font-medium text-emerald-300 transition hover:bg-emerald-400/20">
            <BarChart3 size={16} /> Overview
          </button>
          <label className={`flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2.5 text-sm font-medium text-emerald-300 transition hover:bg-emerald-400/20 ${uploading ? "pointer-events-none opacity-60" : ""}`}>
            <Upload size={16} /> {uploading ? "Uploading..." : "Upload Excel"}
            <input type="file" accept=".xlsx,.xls" className="hidden" disabled={uploading} onChange={(event) => { void uploadCustomers(event.target.files?.[0]); event.currentTarget.value = ""; }} />
          </label>
          <button onClick={() => void loadCustomers()} className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-400 transition hover:bg-white/10 hover:text-white" aria-label="Refresh customers">
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">{error}</div>}

      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-4">
          <div className="flex items-center gap-3"><div className="rounded-xl bg-emerald-500/10 p-2 text-emerald-400"><Users size={18} /></div><div><p className="font-semibold text-white">Customer directory</p><p className="text-xs text-slate-500">{filteredCustomers.length} customers</p></div></div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500">
              <tr><th className="px-5 py-4 font-medium">Code</th><th className="px-5 py-4 font-medium">Customer name</th><th className="px-5 py-4 font-medium">Branch</th><th className="px-5 py-4 text-right font-medium">Orders count</th><th className="px-5 py-4 text-right font-medium">Advance received</th><th className="px-5 py-4 text-right font-medium">Net Sales</th></tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {loading ? <tr><td colSpan={6} className="px-5 py-16 text-center text-sm text-slate-500">Loading customers...</td></tr> : filteredCustomers.map((customer) => <tr key={customer.code} onClick={() => setSelectedCustomer(customer)} className="cursor-pointer transition hover:bg-emerald-500/[0.08]"><td className="whitespace-nowrap px-5 py-4 text-xs text-slate-400">{customer.code}</td><td dir="auto" title={customer.name} className="max-w-[320px] truncate px-5 py-4 text-start font-medium text-slate-200">{customer.name}</td><td className="px-5 py-4 text-slate-400">{customer.branches}</td><td className="px-5 py-4 text-right tabular-nums text-slate-300">{customer.orders}</td><td className="px-5 py-4 text-right font-medium tabular-nums text-emerald-300">{money(customer.advance)}</td><td className="px-5 py-4 text-right font-semibold tabular-nums text-white">{money(customer.netQuoted)}</td></tr>)}
              {!loading && !filteredCustomers.length && <tr><td colSpan={6} className="px-5 py-16 text-center"><Users size={25} className="mx-auto mb-3 text-slate-600" /><p className="text-sm text-slate-400">No customer data available</p><p className="mt-1 text-xs text-slate-600">Import sales invoice data to create the customer directory.</p></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {selectedCustomer && (
        <div className="fixed inset-0 z-[70] flex justify-end bg-black/75 backdrop-blur-sm" onClick={() => setSelectedCustomer(null)}>
          <div className="animate-[slideInRight_220ms_ease-out] flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-l-2xl border border-emerald-400/20 bg-[#0b1712] shadow-2xl shadow-black/60" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between border-b border-white/[0.08] px-5 py-4 sm:px-6">
              <div>
                <p className="text-xs uppercase tracking-[0.16em] text-emerald-400">Customer overview</p>
                <h3 dir="auto" className="mt-1 text-start text-xl font-semibold text-white">{selectedCustomer.name}</h3>
                <p className="mt-1 text-xs text-slate-500">Code: {selectedCustomer.code}</p>
              </div>
              <button onClick={() => setSelectedCustomer(null)} aria-label="Close customer overview" className="rounded-xl border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button>
            </div>

            <div className="min-h-0 overflow-y-auto p-5 sm:p-6">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {[
                  ["Customer name", selectedCustomer.name],
                  ["Customer code", selectedCustomer.code],
                  ["Branch", selectedCustomer.branches],
                  ["Order count", String(selectedCustomer.orders)],
                  ["Advance received", money(selectedCustomer.advance)],
                  ["Net Sales", money(selectedCustomer.netQuoted)],
                ].map(([label, value]) => <div key={label} className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 break-words text-sm font-semibold text-white">{value}</p></div>)}
              </div>

              <div className="mt-6 overflow-hidden rounded-xl border border-white/[0.08]">
                <div className="border-b border-white/[0.08] px-4 py-3"><p className="font-semibold text-white">Orders</p><p className="mt-1 text-xs text-slate-500">Sales invoices for this customer</p></div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Sales invoice</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Branch</th><th className="px-4 py-3 text-right">Advance received</th><th className="px-4 py-3 text-right">Net Sales</th></tr></thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {selectedOrders.map((order) => <tr key={order.invoice} className="hover:bg-emerald-500/[0.04]"><td className="px-4 py-3 font-medium text-emerald-300">{order.invoice}</td><td className="px-4 py-3 text-slate-400">{formatDate(order.date)}</td><td className="px-4 py-3 text-slate-400">{order.branch}</td><td className="px-4 py-3 text-right tabular-nums text-emerald-300">{money(order.advance)}</td><td className="px-4 py-3 text-right font-medium tabular-nums text-white">{money(order.netQuoted)}</td></tr>)}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {overviewOpen && (
        <div className="fixed inset-0 z-[65] flex justify-end bg-black/75 backdrop-blur-sm" onClick={() => setOverviewOpen(false)}>
          <div className="animate-[slideInRight_220ms_ease-out] flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-l-2xl border border-emerald-400/20 bg-[#0b1712] shadow-2xl shadow-black/60" onClick={(event) => event.stopPropagation()}>
            <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-5 py-4 sm:px-7 sm:py-5">
              <div><h3 className="text-xl font-semibold text-white">Customer Overview</h3><p className="mt-1 text-xs text-slate-500">Customer activity and collection performance</p></div>
              <button onClick={() => setOverviewOpen(false)} aria-label="Close customer overview" className="rounded-xl border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button>
            </div>
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5 sm:p-7">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                  ["Customers", customers.length],
                  ["Orders", customers.reduce((sum, customer) => sum + customer.orders, 0)],
                  ["Advance received", money(customers.reduce((sum, customer) => sum + customer.advance, 0))],
                  ["Net Sales", money(customers.reduce((sum, customer) => sum + customer.netQuoted, 0))],
                ].map(([label, value]) => <div key={String(label)} className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 break-words text-lg font-semibold text-white">{value}</p></div>)}
              </div>

              <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                <div className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
                  <h4 className="font-semibold text-white">Top customers by Net Sales</h4>
                  <p className="mt-1 text-xs text-slate-500">Highest-value customer accounts</p>
                  <div className="mt-4 h-[360px]">
                    <ResponsiveContainer width="100%" height="100%"><BarChart data={customers.slice(0, 10)} layout="vertical" margin={{ left: 12, right: 18 }}><CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" /><XAxis type="number" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value) => money(Number(value))} /><YAxis type="category" dataKey="name" width={150} stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 9 }} tickFormatter={(value) => String(value).length > 22 ? `${String(value).slice(0, 20)}…` : String(value)} /><Tooltip formatter={(value) => money(Number(value))} contentStyle={{ background: "#102019", border: "1px solid #ffffff20", borderRadius: 12, color: "#fff" }} /><Bar dataKey="netQuoted" fill="#34d399" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer>
                  </div>
                </div>
                <div className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
                  <h4 className="font-semibold text-white">Branch performance</h4>
                  <p className="mt-1 text-xs text-slate-500">Net Sales by branch</p>
                  <div className="mt-4 h-[360px]">
                    <ResponsiveContainer width="100%" height="100%"><BarChart data={branchOverview}><CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" /><XAxis dataKey="name" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} /><YAxis stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value) => money(Number(value))} /><Tooltip formatter={(value) => money(Number(value))} contentStyle={{ background: "#102019", border: "1px solid #ffffff20", borderRadius: 12, color: "#fff" }} /><Bar dataKey="netQuoted" fill="#10b981" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4">
                <h4 className="font-semibold text-white">Monthly customer sales</h4>
                <p className="mt-1 text-xs text-slate-500">Net Sales grouped by invoice month</p>
                <div className="mt-4 h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={monthlySales}>
                      <defs><linearGradient id="customerMonthlySales" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#34d399" stopOpacity={0.4} /><stop offset="95%" stopColor="#34d399" stopOpacity={0} /></linearGradient></defs>
                      <CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" />
                      <XAxis dataKey="month" tickFormatter={formatMonth} stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} />
                      <YAxis stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value) => money(Number(value))} />
                      <Tooltip formatter={(value) => money(Number(value))} contentStyle={{ background: "#102019", border: "1px solid #ffffff20", borderRadius: 12, color: "#fff" }} />
                      <Area type="monotone" dataKey="sales" name="Net Sales" stroke="#34d399" strokeWidth={2.5} fill="url(#customerMonthlySales)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
