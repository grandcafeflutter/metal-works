"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw, Search, Users, X } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type Row = {
  DATE: string; "SALES INVOICE": string; CUSTOMER: string; BRANCH: string; SALESPERSON: string;
  "PRODUCT CODE": string; PRODUCT: string; "PRODUCT TYPE": string; QTY: number; "NET AMOUNT": number;
};

const money = (value: number) => `SAR ${new Intl.NumberFormat("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0)}`;
const monthLabel = (value: string) => { const [year, month] = value.split("-").map(Number); return year && month ? new Date(year, month - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" }).toUpperCase() : value; };
const DATABASE_PAGE_SIZE = 1000;

export default function SalesTeamTabbed() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [rows, setRows] = useState<Row[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [search, setSearch] = useState(""); const [branch, setBranch] = useState("all"); const [selected, setSelected] = useState<string | null>(null); const [tab, setTab] = useState<"invoices" | "products">("invoices");

  const load = async () => {
    setLoading(true);
    const { count, error: countError } = await supabase
      .from("sales_invoice_rows")
      .select("id", { count: "exact", head: true })
      .contains("row_data", { "INVOICE TYPE": "Product" });
    if (countError) {
      setError(countError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const offsets = Array.from(
      { length: Math.ceil((count ?? 0) / DATABASE_PAGE_SIZE) },
      (_, index) => index * DATABASE_PAGE_SIZE
    );
    const results = await Promise.all(
      offsets.map((offset) =>
        supabase
          .from("sales_invoice_rows")
          .select("row_data")
          .contains("row_data", { "INVOICE TYPE": "Product" })
          .order("created_at", { ascending: true })
          .range(offset, offset + DATABASE_PAGE_SIZE - 1)
      )
    );
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      setError(failed.error.message);
      setRows([]);
      setLoading(false);
      return;
    }

    setError("");
    setRows(
      results
        .flatMap((result) => result.data ?? [])
        .map((record) => {
          const raw = record.row_data as Record<string, unknown>;
          return {
            ...raw,
            SALESPERSON:
              raw.SALESPERSON ??
              raw["SALES PERSON"] ??
              raw.Salesperson ??
              raw["Sales Person"] ??
              raw["SALESPERSON NAME"] ??
              raw["Sales Person Name"] ??
              "",
          } as Row;
        })
        .filter((row) => row?.["SALES INVOICE"])
    );
    setLoading(false);
  };
  useEffect(() => { void load(); }, []);

  const people = useMemo(() => { const groups = new Map<string, { name: string; branches: Set<string>; orders: Set<string>; net: number }>(); rows.forEach((row) => { const name = row.SALESPERSON || "Unspecified"; const current = groups.get(name) || { name, branches: new Set<string>(), orders: new Set<string>(), net: 0 }; if (row.BRANCH) current.branches.add(row.BRANCH); current.orders.add(row["SALES INVOICE"]); current.net += Number(row["NET AMOUNT"]) || 0; groups.set(name, current); }); return Array.from(groups.values()).sort((a, b) => b.orders.size - a.orders.size); }, [rows]);
  const branches = Array.from(new Set(people.flatMap((person) => Array.from(person.branches)))).sort();
  const filtered = people.filter((person) => (branch === "all" || person.branches.has(branch)) && person.name.toLowerCase().includes(search.toLowerCase().trim()));
  const person = people.find((item) => item.name === selected);

  const invoices = useMemo(() => { if (!selected) return []; const groups = new Map<string, { invoice: string; customer: string; branch: string; net: number }>(); rows.filter((row) => (row.SALESPERSON || "Unspecified") === selected).forEach((row) => { const invoice = row["SALES INVOICE"]; const current = groups.get(invoice) || { invoice, customer: row.CUSTOMER || "Unspecified", branch: row.BRANCH || "Unspecified", net: 0 }; current.net += Number(row["NET AMOUNT"]) || 0; groups.set(invoice, current); }); return Array.from(groups.values()).sort((a, b) => b.net - a.net); }, [rows, selected]);
  const products = useMemo(() => { if (!selected) return []; const groups = new Map<string, { product: string; code: string; type: string; orders: Set<string>; quantity: number; net: number }>(); rows.filter((row) => (row.SALESPERSON || "Unspecified") === selected).forEach((row) => { const code = row["PRODUCT CODE"] || row.PRODUCT || "UNSPECIFIED"; const current = groups.get(code) || { product: row.PRODUCT || "Unspecified", code, type: row["PRODUCT TYPE"] || "Unspecified", orders: new Set<string>(), quantity: 0, net: 0 }; current.orders.add(row["SALES INVOICE"]); current.quantity += Number(row.QTY) || 0; current.net += Number(row["NET AMOUNT"]) || 0; groups.set(code, current); }); return Array.from(groups.values()).sort((a, b) => b.net - a.net); }, [rows, selected]);
  const monthly = useMemo(() => { if (!selected) return []; const groups = new Map<string, number>(); rows.filter((row) => (row.SALESPERSON || "Unspecified") === selected).forEach((row) => { const month = row.DATE?.slice(0, 7) || "Unknown"; groups.set(month, (groups.get(month) || 0) + (Number(row["NET AMOUNT"]) || 0)); }); return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([month, sales]) => ({ month, sales })); }, [rows, selected]);

  return <div className="space-y-6"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Sales Team</h2><div className="flex flex-wrap justify-end gap-2"><select value={branch} onChange={(event) => setBranch(event.target.value)} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none"><option value="all">All branches</option>{branches.map((item) => <option key={item} value={item}>{item}</option>)}</select><div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search sales team..." className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2.5 pl-9 pr-3 text-sm text-white outline-none sm:w-64" /></div><button onClick={() => void load()} className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-400 hover:bg-white/10 hover:text-white"><RefreshCw size={17} className={loading ? "animate-spin" : ""} /></button></div></div>{error && <div className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">{error}</div>}<div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]"><div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-4">Salesperson</th><th className="px-5 py-4">Branch</th><th className="px-5 py-4 text-right">Invoice count</th><th className="px-5 py-4 text-right">Net Sales</th></tr></thead><tbody className="divide-y divide-white/[0.05]">{loading ? <tr><td colSpan={4} className="px-5 py-16 text-center text-slate-500">Loading...</td></tr> : filtered.map((item) => <tr key={item.name} onClick={() => { setSelected(item.name); setTab("invoices"); }} className="cursor-pointer hover:bg-emerald-500/[0.04]"><td className="px-5 py-4 font-medium text-slate-200">{item.name}</td><td className="px-5 py-4 text-slate-400">{Array.from(item.branches).sort().join(", ") || "Unspecified"}</td><td className="px-5 py-4 text-right tabular-nums text-white">{item.orders.size}</td><td className="px-5 py-4 text-right font-medium tabular-nums text-white">{money(item.net)}</td></tr>)}{!loading && !filtered.length && <tr><td colSpan={4} className="px-5 py-16 text-center text-slate-500">No salespersons found.</td></tr>}</tbody></table></div></div>

    {person && <div className="fixed inset-0 z-[70] flex justify-end bg-black/75 backdrop-blur-sm" onClick={() => setSelected(null)}><div className="animate-[slideInRight_220ms_ease-out] flex h-full w-full flex-col overflow-hidden rounded-l-2xl border border-emerald-400/20 bg-[#0b1712] shadow-2xl shadow-black/60 md:w-[80vw]" onClick={(event) => event.stopPropagation()}><div className="flex shrink-0 items-start justify-between border-b border-white/[0.08] px-5 py-4 sm:px-7 sm:py-5"><div><p className="text-xs uppercase tracking-[0.16em] text-emerald-400">Performance overview</p><h3 className="mt-1 text-xl font-semibold text-white">{person.name}</h3><p className="mt-1 text-xs text-slate-500">{Array.from(person.branches).sort().join(", ") || "Unspecified"}</p></div><button onClick={() => setSelected(null)} aria-label="Close performance overview" className="rounded-xl border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button></div><div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5 sm:p-7"><div className="grid grid-cols-2 gap-3 md:grid-cols-3">{[["Invoice count", person.orders.size], ["Net Sales", money(person.net)], ["Branches", person.branches.size]].map(([label, value]) => <div key={String(label)} className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 text-lg font-semibold text-white">{value}</p></div>)}</div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"><h4 className="font-semibold text-white">Monthly Net Sales</h4><div className="mt-4 h-[280px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={monthly}><CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" /><XAxis dataKey="month" tickFormatter={monthLabel} stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} /><YAxis stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value) => money(Number(value))} /><Tooltip formatter={(value) => money(Number(value))} contentStyle={{ background: "#102019", border: "1px solid #ffffff20", borderRadius: 12, color: "#fff" }} /><Area type="monotone" dataKey="sales" name="Net Sales" stroke="#34d399" strokeWidth={2.5} fill="#34d399" fillOpacity={0.18} /></AreaChart></ResponsiveContainer></div></div><div className="flex gap-2 border-b border-white/[0.08]"><button onClick={() => setTab("invoices")} className={`border-b-2 px-4 py-3 text-sm ${tab === "invoices" ? "border-emerald-400 text-emerald-300" : "border-transparent text-slate-500"}`}>Invoices</button><button onClick={() => setTab("products")} className={`border-b-2 px-4 py-3 text-sm ${tab === "products" ? "border-emerald-400 text-emerald-300" : "border-transparent text-slate-500"}`}>Products</button></div>{tab === "invoices" ? <DetailTable headers={["Sales invoice", "Customer", "Branch", "Net Sales"]}>{invoices.map((item) => <tr key={item.invoice}><td className="px-4 py-3 text-emerald-300">{item.invoice}</td><td className="px-4 py-3 text-slate-300">{item.customer}</td><td className="px-4 py-3 text-slate-400">{item.branch}</td><td className="px-4 py-3 text-right text-white">{money(item.net)}</td></tr>)}</DetailTable> : <DetailTable headers={["Product", "Code", "Type", "Invoice count", "Quantity", "Net Sales"]}>{products.map((item) => <tr key={item.code}><td className="px-4 py-3 text-slate-200">{item.product}</td><td className="px-4 py-3 text-xs text-slate-400">{item.code}</td><td className="px-4 py-3 text-slate-400">{item.type}</td><td className="px-4 py-3 text-right text-white">{item.orders.size}</td><td className="px-4 py-3 text-right text-slate-300">{item.quantity}</td><td className="px-4 py-3 text-right text-white">{money(item.net)}</td></tr>)}</DetailTable>}</div></div></div>}
  </div>;
}

function DetailTable({ headers, children }: { headers: string[]; children: React.ReactNode }) { return <div className="overflow-hidden rounded-2xl border border-white/[0.08]"><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-slate-500"><tr>{headers.map((header, index) => <th key={header} className={`px-4 py-3 ${index >= 3 ? "text-right" : "text-left"}`}>{header}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.06]">{children}</tbody></table></div></div>; }

