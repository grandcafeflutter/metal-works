"use client";



import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, BarChart3, Boxes, ChevronRight, CircleDollarSign, Download, FileText, GitBranch, Package, RefreshCw, Search, ShoppingCart, UserRound, Users, Wrench, X } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { LoadingState } from "@/components/ui/LoadingState";

type Key = "product-sales" | "spare-sales" | "customers" | "branches" | "sales-team" | "products" | "spare-parts";
type Row = Record<string, unknown>;
type Datum = { name: string; value: number };
type ProductSummary = { name: string; code: string; invoices: string[]; quantity: number; sales: number };
type InvoiceSummary = { invoice: string; date: string; customer: string; quantity: number; sales: number };
type InvoiceKind = "Product" | "Spare Parts";
type CustomerSummary = { customer: string; invoices: number; quantity: number; sales: number };
type PausedCustomerSummary = { customer: string; code: string; invoices: number; sales: number; pausedSince: string };
type CustomerSalesHistory = { customer: string; code: string; salesByYear: Record<string, number>; products?: string[]; branches?: string[] };
type SalesTeamHistory = { agent: string; salesByYear: Record<string, number> };
type CustomerView = "table" | "graph";
type Filters = { agent: string[]; customer: string[]; classification: string[]; product: string[]; manufacturer: string[]; branch: string[] };
type OptionFilterProps = { options: string[]; value: string; label: string; onChange: (value: string) => void; wide?: boolean };
type MultiFilterProps = { options: string[]; value: string[]; label: string; onChange: (value: string[]) => void };

const PAGE_SIZE = 1000;
const currentCalendarYear = String(new Date().getFullYear());
const money = (value: number) => `SAR ${new Intl.NumberFormat("en-AE", { maximumFractionDigits: 0 }).format(value || 0)}`;
const chartAmount = (value: number) => new Intl.NumberFormat("en-AE", { maximumFractionDigits: 0 }).format(value || 0);
const trendBarColor = (value: number, maximum: number) => value >= maximum * 0.75 ? "#22c55e" : value >= maximum * 0.25 ? "#3b82f6" : "#ef4444";
const text = (value: unknown) => value === null || value === undefined ? "" : String(value).trim();
const num = (value: unknown) => Number(value) || 0;
const field = (row: Row, key: string, alternate?: string) => text(row[key] ?? (alternate ? row[alternate] : ""));
const filterValue = (row: Row, key: string, alternate?: string) => field(row, key, alternate) || "Unspecified";
const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const queryParam = (key: string, fallback: string) => typeof window === "undefined" ? fallback : new URLSearchParams(window.location.search).get(key) || fallback;
const queryList = (key: string) => typeof window === "undefined" ? [] : new URLSearchParams(window.location.search).getAll(key);
const menu: Array<{ id: Key; label: string; icon: ComponentType<{ size?: number; className?: string }> }> = [
  { id: "product-sales", label: "Product Sales", icon: FileText }, { id: "spare-sales", label: "Spare Parts Sales", icon: Wrench },
  { id: "customers", label: "Customers", icon: Users }, { id: "branches", label: "Branches", icon: GitBranch }, { id: "sales-team", label: "Sales Team", icon: UserRound },
  { id: "products", label: "Products", icon: Package }, { id: "spare-parts", label: "Spare Parts", icon: Boxes },
];

function SearchableDropdown({ options, value, label, onChange, wide = false }: OptionFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  const matches = options.filter((option) => option.toLowerCase().includes(query.toLowerCase())).slice(0, 100);
  useEffect(() => {
    const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const choose = (next: string) => { onChange(next); setQuery(""); setOpen(false); };
  return <div ref={ref} className={`relative min-w-0 flex-1 basis-full sm:basis-[160px] lg:basis-[180px] lg:max-w-[220px] ${wide ? "xl:max-w-md" : ""}`}>
    <div className="flex items-center rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5">
      <Search size={15} className="mr-2 shrink-0 text-slate-500" />
      <input value={open ? query : value === "all" ? "" : value} onFocus={() => { setOpen(true); setQuery(""); }} onChange={(event) => { setOpen(true); setQuery(event.target.value); }} placeholder={`All ${label}`} aria-label={`Filter by ${label}`} className="min-w-0 flex-1 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-500" />
      {value !== "all" && <button type="button" onClick={() => choose("all")} className="ml-2 text-slate-500 hover:text-white" aria-label={`Clear ${label}`}><X size={14} /></button>}
    </div>
    {open && <div className="absolute left-0 top-full z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#102019] p-1 shadow-2xl">
      <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => choose("all")} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-emerald-400/10 hover:text-white"><span className={`flex h-4 w-4 items-center justify-center rounded border ${value === "all" ? "border-emerald-400 bg-emerald-400 text-[#07130d]" : "border-white/20"}`}>{value === "all" ? "✓" : ""}</span>All {label}</button>
      {matches.length ? matches.map((option) => <button type="button" key={option} onMouseDown={(event) => event.preventDefault()} onClick={() => choose(option)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-emerald-400/10 hover:text-white"><span className={`flex h-4 w-4 items-center justify-center rounded border ${value === option ? "border-emerald-400 bg-emerald-400 text-[#07130d]" : "border-white/20"}`}>{value === option ? "✓" : ""}</span>{option}</button>) : <p className="px-3 py-3 text-sm text-slate-500">No matches found</p>}
      {matches.length === 100 && <p className="px-3 py-2 text-xs text-slate-600">Type to narrow the results</p>}
    </div>}
  </div>;
}

function SearchableMultiFilter({ options, value, label, onChange }: MultiFilterProps) {
  const [open, setOpen] = useState(false); const [query, setQuery] = useState(""); const ref = useRef<HTMLDivElement>(null);
  const matches = options.filter((option) => option.toLowerCase().includes(query.toLowerCase())).slice(0, 100);
  useEffect(() => { const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); }; document.addEventListener("mousedown", close); return () => document.removeEventListener("mousedown", close); }, []);
  const toggle = (option: string) => onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option]);
  return <div ref={ref} className="relative min-w-0 flex-1 basis-full sm:basis-[160px] lg:basis-[180px] lg:max-w-[220px]"><div className="flex items-center rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5"><Search size={15} className="mr-2 shrink-0 text-slate-500" /><input value={open ? query : value.length === 1 ? value[0] : value.length > 1 ? `${value.length} selected` : ""} onFocus={() => { setOpen(true); setQuery(""); }} onChange={(event) => { setOpen(true); setQuery(event.target.value); }} placeholder={`All ${label}`} aria-label={`Filter by ${label}`} className="min-w-0 flex-1 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-500" />{value.length > 0 && <button type="button" onClick={() => { onChange([]); setQuery(""); }} className="ml-2 text-slate-500 hover:text-white" aria-label={`Clear ${label}`}><X size={14} /></button>}</div>{open && <div className="absolute left-0 top-full z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#102019] p-1 shadow-2xl">{matches.length ? matches.map((option) => <button type="button" key={option} onMouseDown={(event) => event.preventDefault()} onClick={() => toggle(option)} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-emerald-400/10 hover:text-white"><span className={`flex h-4 w-4 items-center justify-center rounded border ${value.includes(option) ? "border-emerald-400 bg-emerald-400 text-[#07130d]" : "border-white/20"}`}>{value.includes(option) ? "✓" : ""}</span>{option}</button>) : <p className="px-3 py-3 text-sm text-slate-500">No matches found</p>}{matches.length === 100 && <p className="px-3 py-2 text-xs text-slate-600">Type to narrow the results</p>}</div>}</div>;
}

function InvoiceTable({ title, invoices, onSelect }: { title: string; invoices: InvoiceSummary[]; onSelect: (invoice: InvoiceSummary) => void }) {
  return <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 xl:col-span-2">
    <h2>{title}</h2>
    <div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.08]">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">#</th><th className="px-4 py-3">Invoice Number</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Net Sales</th></tr></thead>
        <tbody className="divide-y divide-white/[0.06]">{invoices.map((invoice, index) => <tr key={invoice.invoice} onClick={() => onSelect(invoice)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onSelect(invoice); }} role="button" tabIndex={0} className="cursor-pointer hover:bg-emerald-400/[0.06] focus:bg-emerald-400/[0.06] focus:outline-none"><td className="px-4 py-3 text-slate-500">{index + 1}</td><td className="px-4 py-3 font-semibold text-emerald-300">{invoice.invoice}</td><td className="px-4 py-3 text-slate-400">{invoice.date || "-"}</td><td className="max-w-[360px] truncate px-4 py-3 text-slate-300" title={invoice.customer}>{invoice.customer}</td><td className="px-4 py-3 text-right tabular-nums text-slate-300">{invoice.quantity.toLocaleString()}</td><td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-300">{money(invoice.sales)}</td></tr>)}{!invoices.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No invoices found for the selected customer and filters.</td></tr>}</tbody>
      </table>
    </div>
  </div>;
}

function InvoiceDetailModal({ invoice, rows, onClose }: { invoice: { number: string; type: InvoiceKind }; rows: Row[]; onClose: () => void }) {
  const first = rows[0];
  const quantity = rows.reduce((sum, row) => sum + num(row.QTY ?? row["Qty."] ?? row.Qty), 0);
  const net = rows.reduce((sum, row) => sum + num(row["NET AMOUNT"] ?? row["Net Amount"]), 0);
  const gross = rows.reduce((sum, row) => sum + num(row.GROSS ?? row.Gross), 0);
  const discount = rows.reduce((sum, row) => sum + num(row["TOTAL DISCOUNT"] ?? row["Total Discount"]), 0);
  return <div className="fixed inset-0 z-[90] flex justify-end bg-black/65 backdrop-blur-sm" onClick={onClose}>
    <section className="flex h-full w-full max-w-3xl flex-col border-l border-white/10 bg-[#0b1511] shadow-2xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={`Invoice details ${invoice.number}`}>
      <div className="flex items-center justify-between border-b border-white/10 p-6"><div><p className="text-xs uppercase tracking-widest text-emerald-400">Invoice details</p><h2 className="mt-2 text-xl font-semibold">{invoice.number}</h2></div><button type="button" onClick={onClose} className="rounded-lg border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close invoice details"><X size={19} /></button></div>
      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3">{[["Invoice date", first ? field(first, "DATE", "Date") : ""], ["Invoice type", invoice.type], ["Customer code", first ? field(first, "CUSTOMER CODE", "Customer Code") : ""], ["Branch", first ? field(first, "BRANCH", "Branch") : ""], ["Manufacturer", first ? field(first, "MANUFACTURER", "MANUFACTURE") : ""], ["Salesperson", first ? field(first, "SALESPERSON", "SALES PERSON") : ""]].map(([label, value]) => <div key={label} className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 break-words text-sm font-medium text-slate-200">{value || "-"}</p></div>)}</div>
        <div><p className="text-xs uppercase tracking-wider text-slate-500">Customer</p><h3 className="mt-2 text-lg font-semibold">{first ? filterValue(first, "CUSTOMER", "Customer name") : "-"}</h3></div>
        <div className="overflow-x-auto rounded-xl border border-white/[0.08]"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-white/[0.04] text-xs text-slate-500"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Code</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Rate</th><th className="px-4 py-3 text-right">Net amount</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{rows.map((row, index) => <tr key={`${invoice.number}-${index}`}><td className="px-4 py-3"><p className="font-medium text-slate-200">{field(row, "PRODUCT", "Product") || "Unspecified"}</p><p className="mt-1 text-xs text-slate-500">{field(row, "PRODUCT TYPE", "Product Type")}</p></td><td className="px-4 py-3 text-xs text-slate-400">{field(row, "PRODUCT CODE", "Product Code") || "-"}</td><td className="px-4 py-3 text-right tabular-nums text-slate-300">{num(row.QTY ?? row["Qty."] ?? row.Qty).toLocaleString()}</td><td className="px-4 py-3 text-right tabular-nums text-slate-300">{money(num(row.Rate ?? row.RATE ?? row["Unit Price"]))}</td><td className="px-4 py-3 text-right font-medium tabular-nums text-emerald-300">{money(num(row["NET AMOUNT"] ?? row["Net Amount"]))}</td></tr>)}{!rows.length && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">No invoice line items found.</td></tr>}</tbody></table></div>
        <div className="ml-auto max-w-sm space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-5">{[["Quantity", quantity.toLocaleString()], ["Gross amount", money(gross)], ["Total discount", money(discount)], ["Net amount", money(net)]].map(([label, value]) => <div key={label} className="flex justify-between gap-4 text-sm"><span className="text-slate-400">{label}</span><span className="font-medium tabular-nums text-slate-200">{value}</span></div>)}</div>
      </div>
    </section>
  </div>;
}

function TopCustomersTable({ customers, totalSales }: { customers: CustomerSummary[]; totalSales: number }) {
  const salesTotal = totalSales || 1;
  return <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 xl:col-span-2">
    <h2>Top 20 Customers by Net Sales</h2>
    <div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.08]">
      <table className="w-full min-w-[700px] text-left text-sm">
        <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">#</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3 text-right">Invoices</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Net Sales</th><th className="px-4 py-3 text-right">% of Total</th></tr></thead>
        <tbody className="divide-y divide-white/[0.06]">{customers.map((customer, index) => <tr key={customer.customer} className="hover:bg-white/[0.03]"><td className="px-4 py-3 text-slate-500">{index + 1}</td><td className="max-w-[480px] truncate px-4 py-3 font-medium text-slate-200" title={customer.customer}>{customer.customer}</td><td className="px-4 py-3 text-right tabular-nums text-slate-300">{customer.invoices.toLocaleString()}</td><td className="px-4 py-3 text-right tabular-nums text-slate-300">{customer.quantity.toLocaleString()}</td><td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-300">{money(customer.sales)}</td><td className="px-4 py-3 text-right font-semibold tabular-nums text-sky-300">{((customer.sales / salesTotal) * 100).toFixed(1)}%</td></tr>)}{!customers.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">No customers found.</td></tr>}</tbody>
      </table>
    </div>
  </div>;
}

function CustomerSalesHistoryTable({ customers, years }: { customers: CustomerSalesHistory[]; years: number[] }) {
  return <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 xl:col-span-2">
    <h2>Top 30 Customers — Net Sales by Year</h2>
    <div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.08]">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">#</th><th className="px-4 py-3">Customer Name</th><th className="px-4 py-3">Customer Code</th>{years.map((yearValue) => <th key={yearValue} className="px-4 py-3 text-right">{yearValue}</th>)}</tr></thead>
        <tbody className="divide-y divide-white/[0.06]">{customers.map((customer, index) => { const values = years.map((yearValue) => customer.salesByYear[String(yearValue)] ?? 0); const minimum = Math.min(...values, 0); const maximum = Math.max(...values, 0); return <tr key={`${customer.code}-${customer.customer}`} className="hover:bg-white/[0.03]"><td className="px-4 py-3 text-slate-500">{index + 1}</td><td className="max-w-[360px] truncate px-4 py-3 font-medium text-slate-200" title={customer.customer}>{customer.customer}</td><td className="px-4 py-3 text-slate-400">{customer.code || "-"}</td>{years.map((yearValue) => { const value = customer.salesByYear[String(yearValue)] ?? 0; const ratio = maximum === minimum ? 1 : (value - minimum) / (maximum - minimum); const tone = value === 0 || ratio < 0.34 ? "border-red-400/20 bg-red-400/10 text-red-300" : ratio < 0.67 ? "border-amber-400/20 bg-amber-400/10 text-amber-300" : "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"; const level = ratio < 0.34 ? "Low sales" : ratio < 0.67 ? "Medium sales" : "High sales"; return <td key={yearValue} className="whitespace-nowrap px-2 py-2 text-right font-semibold tabular-nums"><span className={`inline-flex min-w-[112px] justify-end rounded-lg border px-2 py-1 ${tone}`} title={level}>{money(value)}</span></td>; })}</tr>; })}{!customers.length && <tr><td colSpan={3 + years.length} className="px-4 py-10 text-center text-slate-500">No customer sales found.</td></tr>}</tbody>
      </table>
    </div>
  </div>;
}

function AllCustomerSalesHistoryModal({ customers, years, onClose }: { customers: CustomerSalesHistory[]; years: number[]; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [yearFilter, setYearFilter] = useState("all"); const [productFilter, setProductFilter] = useState("all"); const [branchFilter, setBranchFilter] = useState("all");
  const products = [...new Set(customers.flatMap((customer) => customer.products ?? []))].sort(); const branches = [...new Set(customers.flatMap((customer) => customer.branches ?? []))].sort();
  const visible = customers.filter((customer) => `${customer.customer} ${customer.code}`.toLowerCase().includes(query.trim().toLowerCase()) && (productFilter === "all" || customer.products?.includes(productFilter)) && (branchFilter === "all" || customer.branches?.includes(branchFilter)));
  const shownYears = yearFilter === "all" ? years : years.filter((year) => year <= Number(yearFilter));
  return <div className="fixed inset-0 z-[85] bg-black/65 backdrop-blur-sm" onClick={onClose}>
    <aside className="absolute bottom-0 right-0 top-0 flex w-[90vw] max-w-none flex-col border-l border-white/10 bg-[#0b1913] shadow-2xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="All customer sales by year">
      <div className="flex items-center justify-between border-b border-white/10 px-6 py-5"><div><p className="text-xs uppercase tracking-widest text-emerald-400">Customer sales history</p><h2 className="mt-1 text-xl font-semibold">All Customers — Net Sales by Year</h2></div><button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close all customers"><X size={19} /></button></div>
      <div className="grid grid-cols-1 gap-2 border-b border-white/10 p-5 md:grid-cols-[minmax(0,1fr)_150px_180px_160px]"><div className="flex items-center rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5"><Search size={15} className="mr-2 text-slate-500" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search customer name or code..." className="min-w-0 flex-1 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-500" /></div><select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300"><option value="all">All years</option>{years.map((yearValue) => <option key={yearValue} value={String(yearValue)}>{yearValue}</option>)}</select><select value={productFilter} onChange={(event) => setProductFilter(event.target.value)} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300"><option value="all">All products</option>{products.map((product) => <option key={product} value={product}>{product}</option>)}</select><select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300"><option value="all">All branches</option>{branches.map((branch) => <option key={branch} value={branch}>{branch}</option>)}</select></div>
      <div className="min-h-0 flex-1 overflow-auto p-5"><table className="w-full min-w-[820px] text-left text-sm"><thead className="sticky top-0 bg-[#0b1913] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-3 py-3">#</th><th className="px-3 py-3">Customer Name</th><th className="px-3 py-3">Customer Code</th>{shownYears.map((yearValue) => <th key={yearValue} className="px-3 py-3 text-right">{yearValue}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.06]">{visible.map((customer, index) => { const values = shownYears.map((yearValue) => customer.salesByYear[String(yearValue)] ?? 0); const minimum = Math.min(...values, 0); const maximum = Math.max(...values, 0); return <tr key={`${customer.code}-${customer.customer}`} className="hover:bg-white/[0.03]"><td className="px-3 py-3 text-slate-500">{index + 1}</td><td className="max-w-[360px] truncate px-3 py-3 font-medium text-slate-200" title={customer.customer}>{customer.customer}</td><td className="px-3 py-3 text-slate-400">{customer.code || "-"}</td>{shownYears.map((yearValue) => { const value = customer.salesByYear[String(yearValue)] ?? 0; const ratio = maximum === minimum ? 1 : (value - minimum) / (maximum - minimum); const tone = value === 0 || ratio < 0.34 ? "border-red-400/20 bg-red-400/10 text-red-300" : ratio < 0.67 ? "border-amber-400/20 bg-amber-400/10 text-amber-300" : "border-emerald-400/20 bg-emerald-400/10 text-emerald-300"; return <td key={yearValue} className="px-2 py-2 text-right"><span className={`inline-flex min-w-[120px] justify-end rounded-lg border px-2 py-1 font-semibold tabular-nums ${tone}`}>{money(value)}</span></td>; })}</tr>; })}{!visible.length && <tr><td colSpan={3 + shownYears.length} className="px-3 py-12 text-center text-slate-500">No customers found.</td></tr>}</tbody></table></div>
    </aside>
  </div>;
}

function CustomerSalesHistorySection({ customers, years, view, onViewChange, options, selectedCustomer, onCustomerChange }: { customers: CustomerSalesHistory[]; years: number[]; view: CustomerView; onViewChange: (view: CustomerView) => void; options: string[]; selectedCustomer: string; onCustomerChange: (customer: string) => void }) {
  const [viewAllOpen, setViewAllOpen] = useState(false);
  const topCustomers = customers.slice(0, 30);
  const graphData = selectedCustomer === "all"
    ? topCustomers.map((customer) => ({ name: customer.customer.length > 28 ? `${customer.customer.slice(0, 28)}…` : customer.customer, value: years.reduce((sum, yearValue) => sum + (customer.salesByYear[String(yearValue)] ?? 0), 0) }))
    : (topCustomers.find((customer) => customer.customer === selectedCustomer) ? years.map((yearValue) => ({ name: String(yearValue), value: topCustomers.find((customer) => customer.customer === selectedCustomer)?.salesByYear[String(yearValue)] ?? 0 })) : []);
  return <div className="xl:col-span-2">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-medium text-white">Top 30 Customers — Net Sales by Year</h2><div className="flex items-center gap-2"><button type="button" onClick={() => setViewAllOpen(true)} className="rounded-lg border border-sky-400/25 bg-sky-400/10 px-3 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-400/20">View all</button><div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-1"><button type="button" onClick={() => onViewChange("table")} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${view === "table" ? "bg-emerald-400 text-[#07130d]" : "text-slate-400 hover:text-white"}`}>Table</button><button type="button" onClick={() => onViewChange("graph")} className={`rounded-lg px-3 py-1.5 text-xs font-medium ${view === "graph" ? "bg-emerald-400 text-[#07130d]" : "text-slate-400 hover:text-white"}`}>Graph</button></div></div></div>
    {view === "table" ? <CustomerSalesHistoryTable customers={topCustomers} years={years} /> : <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="text-base font-medium text-slate-200">Customer sales line chart</h3><div className="w-full max-w-md min-w-[280px]"><SearchableDropdown options={options} value={selectedCustomer} label="customer" onChange={onCustomerChange} wide /></div></div><div className="h-[420px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={graphData} margin={{ top: 24, right: 24, left: 48, bottom: 8 }}><CartesianGrid stroke="#ffffff12" /><XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} /><YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} /><Tooltip formatter={(value) => money(Number(value))} /><Line type="monotone" dataKey="value" stroke="#38bdf8" strokeWidth={3} dot={{ r: 4, fill: "#38bdf8" }}><LabelList dataKey="value" position="top" formatter={(value) => money(Number(value))} fill="#94a3b8" fontSize={10} /></Line></LineChart></ResponsiveContainer></div></div>}
    {viewAllOpen && <AllCustomerSalesHistoryModal customers={customers} years={years} onClose={() => setViewAllOpen(false)} />}
  </div>;
}

function BranchesOverview({ branches, trend, names }: { branches: Array<{ branch: string; customers: number; sales: number; netSales: number }>; trend: Array<Record<string, unknown>>; names: string[] }) {
  return <div className="mb-5 space-y-5 xl:col-span-2">
    <div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{branches.map((branch) => <div key={branch.branch} className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="truncate text-sm text-slate-400" title={branch.branch}>{branch.branch}</p><div className="mt-5 grid grid-cols-3 gap-3"><div><p className="text-xs text-slate-500">Customers</p><p className="mt-1 text-2xl font-semibold text-sky-300">{branch.customers.toLocaleString()}</p></div><div><p className="text-xs text-slate-500">Sales count</p><p className="mt-1 text-2xl font-semibold text-emerald-300">{branch.sales.toLocaleString()}</p></div><div><p className="text-xs text-slate-500">Net sales</p><p className="mt-1 text-lg font-semibold text-amber-300">{money(branch.netSales)}</p></div></div></div>)}{!branches.length && <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 text-slate-500">No branch data found.</div>}</div></div>
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><h2>Branch Sales Performance</h2><div className="mt-4 h-[380px]"><ResponsiveContainer width="100%" height="100%"><LineChart data={trend} margin={{ top: 24, right: 24, left: 48, bottom: 8 }}><CartesianGrid stroke="#ffffff12" /><XAxis dataKey="period" tick={{ fill: "#94a3b8", fontSize: 11 }} /><YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} /><Tooltip formatter={(value) => money(Number(value))} />{names.map((name, index) => <Line key={name} type="monotone" dataKey={name} name={name} stroke={["#38bdf8", "#34d399", "#fbbf24", "#a78bfa", "#fb7185"][index % 5]} strokeWidth={2} dot={false} />)}</LineChart></ResponsiveContainer></div></div>
  </div>;
}

function SalesTeamOverview({ totalMembers, branches }: { totalMembers: number; branches: Array<{ branch: string; members: number }> }) {
  return <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:col-span-2"><div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-5"><p className="text-sm text-slate-400">Total team members</p><p className="mt-2 text-4xl font-semibold text-emerald-300">{totalMembers.toLocaleString()}</p></div>{branches.map((branch) => <div key={branch.branch} className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="truncate text-sm text-slate-400" title={branch.branch}>{branch.branch}</p><p className="mt-4 text-xs text-slate-500">Sales team members</p><p className="mt-1 text-3xl font-semibold text-sky-300">{branch.members.toLocaleString()}</p></div>)}{!branches.length && <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 text-slate-500">No sales team data found.</div>}</div>;
}

function SalesTeamHistoryTable({ agents, years }: { agents: SalesTeamHistory[]; years: number[] }) {
  return <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 xl:col-span-2"><h2>Sales Team — Net Sales by Year</h2><div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.08]"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">#</th><th className="px-4 py-3">Agent Name</th>{years.map((year) => <th key={year} className="px-4 py-3 text-right">{year}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.06]">{agents.map((agent, index) => <tr key={agent.agent} className="hover:bg-white/[0.03]"><td className="px-4 py-3 text-slate-500">{index + 1}</td><td className="px-4 py-3 font-medium text-slate-200">{agent.agent}</td>{years.map((year) => <td key={year} className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-300">{money(agent.salesByYear[String(year)] ?? 0)}</td>)}</tr>)}{!agents.length && <tr><td colSpan={2 + years.length} className="px-4 py-10 text-center text-slate-500">No sales team data found.</td></tr>}</tbody></table></div></div>;
}

export default function ReportsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [selected, setSelected] = useState<Key>(() => queryParam("selected", "product-sales") as Key);
  const [yearSelections, setYearSelections] = useState<string[]>(() => { const selectedYears = queryList("year"); const initialYear = queryParam("year", "all"); return selectedYears.length ? selectedYears : initialYear === "all" ? [] : [initialYear]; }); const year = yearSelections.length === 1 ? yearSelections[0] : "all"; const [month, setMonth] = useState(() => queryParam("month", "all"));
  const [customerType, setCustomerType] = useState<"Product" | "Spare Parts">(() => queryParam("customerType", "Product") as "Product" | "Spare Parts");
  const [allCustomersOpen, setAllCustomersOpen] = useState(false); const [pausedCustomersOpen, setPausedCustomersOpen] = useState(false); const [pausedCustomerSearch, setPausedCustomerSearch] = useState(""); const [customerTableSearch, setCustomerTableSearch] = useState("");
  const [customerView, setCustomerView] = useState<CustomerView>("table"); const [customerGraphCustomer, setCustomerGraphCustomer] = useState("all");
  const reportRef = useRef<HTMLDivElement>(null); const [pdfExporting, setPdfExporting] = useState(false); const [pptExporting, setPptExporting] = useState(false);
  const [filters, setFilters] = useState<Filters>(() => ({ agent: queryList("agent"), customer: queryList("customer"), classification: queryList("classification"), product: queryList("product"), manufacturer: queryList("manufacturer"), branch: queryList("branch") }));
  const [rows, setRows] = useState<Row[]>([]); const [loading, setLoading] = useState(true); const [backgroundLoading, setBackgroundLoading] = useState(false); const [loadProgress, setLoadProgress] = useState(0); const [error, setError] = useState("");
  const [selectedInvoice, setSelectedInvoice] = useState<{ number: string; type: InvoiceKind } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setBackgroundLoading(false);
    setLoadProgress(5);
    const fetchAndEnrich = async (fromYear?: number, toYear = fromYear) => {
      const loaded: Row[] = [];
      let offset = 0;
      while (true) {
        const baseQuery = supabase.from("sales_invoice_rows").select("row_data").order("created_at", { ascending: true });
        const query = fromYear ? baseQuery.gte("row_data->>DATE", `${fromYear}-01-01`).lt("row_data->>DATE", `${(toYear ?? fromYear) + 1}-01-01`) : baseQuery;
        const { data, error: pageError } = await query.range(offset, offset + PAGE_SIZE - 1);
        if (pageError) throw pageError;
        loaded.push(...(data ?? []).map((record) => record.row_data as Row));
        if (!data || data.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }
      const codes = [...new Set(loaded.map((row) => field(row, "PRODUCT CODE", "Product Code")).filter(Boolean))];
      const products = new Map<string, { classification_type: string | null; manufacturer: string | null }>();
      for (let index = 0; index < codes.length; index += 500) {
        const { data, error: productError } = await supabase.from("products").select("product_code, classification_type, manufacturer").in("product_code", codes.slice(index, index + 500));
        if (productError) throw productError;
        (data ?? []).forEach((product) => products.set(text(product.product_code).toUpperCase(), product));
      }
      return loaded.map((row) => { const product = products.get(field(row, "PRODUCT CODE", "Product Code").toUpperCase()); return product ? { ...row, "CLASSIFICATION TYPE": text(product.classification_type) || "Unspecified", MANUFACTURER: field(row, "MANUFACTURER", "MANUFACTURE") || text(product.manufacturer) } : { ...row, "CLASSIFICATION TYPE": "Unspecified" }; });
    };
    try {
      const initialRows = await fetchAndEnrich(Number(currentCalendarYear));
      setRows(initialRows);
      setError("");
      setLoading(false);
      setBackgroundLoading(true);
      setLoadProgress(40);
      void (async () => {
        let mergedRows = initialRows;
        const firstHistoricalYear = 2000;
        const historicalWindowCount = Math.max(1, Math.ceil((Number(currentCalendarYear) - firstHistoricalYear) / 3));
        let completedWindows = 0;
        for (let endYear = Number(currentCalendarYear) - 1; endYear >= firstHistoricalYear; endYear -= 3) {
          const startYear = Math.max(2000, endYear - 2);
          try {
            const historicalRows = await fetchAndEnrich(startYear, endYear);
            mergedRows = [...mergedRows, ...historicalRows];
            setRows(mergedRows);
          } catch (backgroundError) {
            console.error("Unable to load historical report data", backgroundError);
          }
          completedWindows += 1;
          setLoadProgress(40 + (completedWindows / historicalWindowCount) * 60);
        }
        setBackgroundLoading(false);
        setLoadProgress(100);
      })();
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load report data.");
      setLoading(false);
      setBackgroundLoading(false);
    }
  }, [supabase]);

  useEffect(() => { const handle = window.setTimeout(() => void load(), 0); return () => window.clearTimeout(handle); }, [load]);

  const available = useMemo(() => {
    const reportRows = rows.filter((row) => field(row, "INVOICE TYPE", "Invoice Type") === (selected === "customers" || selected === "branches" ? customerType : selected === "spare-sales" || selected === "spare-parts" ? "Spare Parts" : "Product"));
    const values = (key: string, alternate?: string) => [...new Set(reportRows.map((row) => filterValue(row, key, alternate)))].sort();
    return { agent: values("SALESPERSON", "SALES PERSON"), customer: values("CUSTOMER", "Customer name"), classification: values("CLASSIFICATION TYPE", "Classification Type"), product: values("PRODUCT", "Product"), manufacturer: values("MANUFACTURER", "MANUFACTURE"), branch: values("BRANCH", "Branch") };
  }, [customerType, rows, selected]);

  const report = useMemo(() => {
    const branchReport = selected === "branches"; const spare = selected === "spare-sales" || selected === "spare-parts" || (selected === "customers" && customerType === "Spare Parts");
    const selectedRows = rows.filter((row) => { const date = field(row, "DATE", "Date"); const type = field(row, "INVOICE TYPE", "Invoice Type") || "Product"; return (branchReport ? type === customerType : type === (spare ? "Spare Parts" : "Product")) && (yearSelections.length === 0 || yearSelections.includes(date.slice(0, 4))) && (month === "all" || date.slice(5, 7) === month) && (filters.agent.length === 0 || filters.agent.includes(filterValue(row, "SALESPERSON", "SALES PERSON"))) && (filters.customer.length === 0 || filters.customer.includes(filterValue(row, "CUSTOMER", "Customer name"))) && (filters.classification.length === 0 || filters.classification.includes(filterValue(row, "CLASSIFICATION TYPE", "Classification Type"))) && (filters.product.length === 0 || filters.product.includes(filterValue(row, "PRODUCT", "Product"))) && (filters.manufacturer.length === 0 || filters.manufacturer.includes(filterValue(row, "MANUFACTURER", "MANUFACTURE"))) && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch"))); });

    const maps = Object.fromEntries(["branches", "classification", "engineers", "manufacturers", "products"].map((key) => [key, new Map<string, number>()])) as Record<string, Map<string, number>>; const productDetails = new Map<string, ProductSummary>();

    const invoices = new Set<string>(); const customers = new Set<string>(); const branchDetails = new Map<string, { customers: Set<string>; invoices: Set<string>; sales: number }>(); const branchTrend = new Map<string, Map<string, number>>(); const teamMembers = new Set<string>(); const teamByBranch = new Map<string, Set<string>>(); const customerSales = new Map<string, number>(); const invoiceSales = new Map<string, number>(); const invoiceDetails = new Map<string, InvoiceSummary>(); const customerDetails = new Map<string, { customer: string; invoices: Set<string>; quantity: number; sales: number }>(); const trend = new Map<string, number>(); let quantity = 0;
    selectedRows.forEach((row) => { const net = num(row["NET AMOUNT"] ?? row["Net Amount"]); const rowQuantity = num(row.QTY ?? row["Qty."] ?? row.Qty); const add = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + net); const invoice = filterValue(row, "SALES INVOICE", "Sales Invoice"); const customer = filterValue(row, "CUSTOMER", "Customer name"); invoices.add(invoice); customers.add(customer); const currentCustomer = customerDetails.get(customer) ?? { customer, invoices: new Set<string>(), quantity: 0, sales: 0 }; currentCustomer.invoices.add(invoice); currentCustomer.quantity += rowQuantity; currentCustomer.sales += net; customerDetails.set(customer, currentCustomer); add(customerSales, customer); add(invoiceSales, invoice); const branch = filterValue(row, "BRANCH", "Branch"); const salesperson = filterValue(row, "SALESPERSON", "SALES PERSON"); teamMembers.add(salesperson); const branchTeam = teamByBranch.get(branch) ?? new Set<string>(); branchTeam.add(salesperson); teamByBranch.set(branch, branchTeam); add(maps.branches, branch); const branchSummary = branchDetails.get(branch) ?? { customers: new Set<string>(), invoices: new Set<string>(), sales: 0 }; branchSummary.customers.add(customer); branchSummary.invoices.add(invoice); branchSummary.sales += net; branchDetails.set(branch, branchSummary); const branchDate = field(row, "DATE", "Date"); const branchPeriod = year === "all" ? branchDate.slice(0, 4) : month === "all" ? branchDate.slice(0, 7) : branchDate.slice(0, 10); const periodSales = branchTrend.get(branchPeriod) ?? new Map<string, number>(); periodSales.set(branch, (periodSales.get(branch) ?? 0) + net); branchTrend.set(branchPeriod, periodSales); add(maps.classification, filterValue(row, "CLASSIFICATION TYPE", "Classification Type")); add(maps.engineers, filterValue(row, "SALESPERSON", "SALES PERSON")); add(maps.manufacturers, filterValue(row, "MANUFACTURER", "MANUFACTURE")); add(maps.products, field(row, "PRODUCT", "Product") || field(row, "PRODUCT CODE", "Product Code") || "Unspecified"); const currentInvoice = invoiceDetails.get(invoice) ?? { invoice, date: field(row, "DATE", "Date"), customer, quantity: 0, sales: 0 }; currentInvoice.quantity += rowQuantity; currentInvoice.sales += net; invoiceDetails.set(invoice, currentInvoice); const productName = field(row, "PRODUCT", "Product") || "Unspecified"; const productCode = field(row, "PRODUCT CODE", "Product Code") || "Unspecified"; const productKey = productCode !== "Unspecified" ? productCode : productName; const productSummary = productDetails.get(productKey) ?? { name: productName, code: productCode, invoices: [], quantity: 0, sales: 0 }; const invoiceNumber = field(row, "SALES INVOICE", "Sales Invoice"); if (invoiceNumber && !productSummary.invoices.includes(invoiceNumber)) productSummary.invoices.push(invoiceNumber); productSummary.quantity += rowQuantity; productSummary.sales += net; productDetails.set(productKey, productSummary); const dateValue = field(row, "DATE", "Date"); const key = year === "all" ? dateValue.slice(0, 4) : month === "all" ? dateValue.slice(0, 7) : dateValue.slice(0, 10); if (key) trend.set(key, (trend.get(key) ?? 0) + net); quantity += rowQuantity; });
    const customerProductSales = new Map<string, number>(); const customerSparePartsSales = new Map<string, number>(); const firstCustomerDates = new Map<string, string>(); rows.filter((row) => { const type = field(row, "INVOICE TYPE", "Invoice Type") || "Product"; return type === customerType && (filters.classification.length === 0 || filters.classification.includes(filterValue(row, "CLASSIFICATION TYPE", "Classification Type"))) && (filters.product.length === 0 || filters.product.includes(filterValue(row, "PRODUCT", "Product"))) && (filters.manufacturer.length === 0 || filters.manufacturer.includes(filterValue(row, "MANUFACTURER", "MANUFACTURE"))) && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch"))); }).forEach((row) => { const customer = filterValue(row, "CUSTOMER", "Customer name"); const date = field(row, "DATE", "Date"); if (customer && date && (!firstCustomerDates.has(customer) || date < (firstCustomerDates.get(customer) ?? date))) firstCustomerDates.set(customer, date); }); const onboarding = new Map<string, number>(); firstCustomerDates.forEach((date) => { const dateYear = date.slice(0, 4); const dateMonth = date.slice(5, 7); if (yearSelections.length > 0 && !yearSelections.includes(dateYear)) return; let label = dateYear; if (yearSelections.length === 1) { if (month !== "all" && dateMonth !== month) return; label = month === "all" ? monthNames[Number(dateMonth) - 1] ?? dateMonth : date.slice(8, 10); } onboarding.set(label, (onboarding.get(label) ?? 0) + 1); }); const customerOnboarding = [...onboarding.entries()].map(([name, value]) => ({ name, value })); if (selected === "customers" && filters.customer.length) rows.filter((row) => { const date = field(row, "DATE", "Date"); const type = field(row, "INVOICE TYPE", "Invoice Type"); return (type === "Product" || type === "Spare Parts") && (yearSelections.length === 0 || yearSelections.includes(date.slice(0, 4))) && (month === "all" || date.slice(5, 7) === month) && filters.customer.includes(filterValue(row, "CUSTOMER", "Customer name")) && (filters.classification.length === 0 || filters.classification.includes(filterValue(row, "CLASSIFICATION TYPE", "Classification Type"))) && (filters.product.length === 0 || filters.product.includes(filterValue(row, "PRODUCT", "Product"))) && (filters.manufacturer.length === 0 || filters.manufacturer.includes(filterValue(row, "MANUFACTURER", "MANUFACTURE"))) && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch"))); }).forEach((row) => { const product = field(row, "PRODUCT", "Product") || field(row, "PRODUCT CODE", "Product Code") || "Unspecified"; const target = field(row, "INVOICE TYPE", "Invoice Type") === "Spare Parts" ? customerSparePartsSales : customerProductSales; target.set(product, (target.get(product) ?? 0) + num(row["NET AMOUNT"] ?? row["Net Amount"])); }); const teamByBranchDetails = [...teamByBranch.entries()].map(([branch, members]) => ({ branch, members: members.size })).sort((first, second) => second.members - first.members); const branchTrendData = [...branchTrend.entries()].sort(([first], [second]) => first.localeCompare(second)).map(([period, values]) => ({ period, ...Object.fromEntries(values) })); const branchNames = [...branchDetails.keys()].sort(); const rank = (map: Map<string, number>, limit: number, truncate = true): Datum[] => [...map.entries()].sort(([, first], [, second]) => second - first).slice(0, limit).map(([name, value]) => ({ name: truncate && name.length > 26 ? `${name.slice(0, 26)}…` : name, value }));
    return { customerOnboarding, teamMembers: teamMembers.size, teamByBranch: teamByBranchDetails, branchTrend: branchTrendData, branchNames, branchDetails: branchNames.map((branch) => ({ branch, customers: branchDetails.get(branch)?.customers.size ?? 0, sales: branchDetails.get(branch)?.invoices.size ?? 0, netSales: branchDetails.get(branch)?.sales ?? 0 })), total: selectedRows.reduce((sum, row) => sum + num(row["NET AMOUNT"] ?? row["Net Amount"]), 0), invoices: invoices.size, customers: customers.size, quantity, classificationBody: [...maps.classification.entries()].find(([name]) => name.toLowerCase() === "body")?.[1] ?? 0, classificationSpareParts: [...maps.classification.entries()].find(([name]) => name.toLowerCase() === "spare parts")?.[1] ?? 0, classificationCommercial: [...maps.classification.entries()].find(([name]) => name.toLowerCase() === "commercial")?.[1] ?? 0, branches: rank(maps.branches, 5), classifications: rank(maps.classification, 8), engineers: rank(maps.engineers, 7), manufacturers: rank(maps.manufacturers, 8), products: [...productDetails.values()].sort((first, second) => second.sales - first.sales).slice(0, 10).map((product) => ({ name: `${product.name} (Qty: ${product.quantity.toLocaleString()})`, value: product.sales })), productDetails: [...productDetails.values()].sort((first, second) => second.sales - first.sales).slice(0, 20), topInvoices: [...invoiceDetails.values()].sort((first, second) => second.sales - first.sales).slice(0, 10), topCustomerDetails: [...customerDetails.values()].map((item) => ({ customer: item.customer, invoices: item.invoices.size, quantity: item.quantity, sales: item.sales })).sort((first, second) => second.sales - first.sales).slice(0, 20), topCustomers: rank(customerSales, 20, false), customerInvoices: rank(invoiceSales, 20, false), customerProducts: rank(customerProductSales, 20, false), customerSpareParts: rank(customerSparePartsSales, 20, false), trend: yearSelections.length !== 1 ? [...trend.entries()].sort(([first], [second]) => first.localeCompare(second)).map(([yearKey, sales]) => ({ month: yearKey, sales })) : month === "all" ? months.map((monthKey, index) => ({ month: monthNames[index], sales: trend.get(`${year}-${monthKey}`) ?? 0 })) : Array.from({ length: new Date(Number(year), Number(month), 0).getDate() }, (_, index) => { const day = String(index + 1).padStart(2, "0"); return { month: day, sales: trend.get(`${year}-${month}-${day}`) ?? 0 }; }) };
  }, [customerType, filters, month, rows, selected, year, yearSelections]);

  const customerLifecycle = useMemo(() => {
    if (selected !== "customers") return { newCustomers: 0, repeatedCustomers: 0, pausedCustomers: 0, newContribution: 0, repeatedContribution: 0, pausedDetails: [] as PausedCustomerSummary[], referenceYear: "" };
    const customerYears = new Map<string, Set<string>>();
    const customerDetails = new Map<string, { code: string; invoices: Set<string>; sales: number; lastDate: string }>();
    const matchingRows = rows.filter((row) => {
      const type = field(row, "INVOICE TYPE", "Invoice Type") || "Product";
      return type === customerType
        && (filters.agent.length === 0 || filters.agent.includes(filterValue(row, "SALESPERSON", "SALES PERSON")))
        && (filters.customer.length === 0 || filters.customer.includes(filterValue(row, "CUSTOMER", "Customer name")))
        && (filters.classification.length === 0 || filters.classification.includes(filterValue(row, "CLASSIFICATION TYPE", "Classification Type")))
        && (filters.product.length === 0 || filters.product.includes(filterValue(row, "PRODUCT", "Product")))
        && (filters.manufacturer.length === 0 || filters.manufacturer.includes(filterValue(row, "MANUFACTURER", "MANUFACTURE")))
        && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch")));
    });
    let latestYear = 0;
    matchingRows.forEach((row) => {
      const customer = filterValue(row, "CUSTOMER", "Customer name");
      const yearValue = Number(field(row, "DATE", "Date").slice(0, 4));
      if (!customer || !yearValue) return;
      latestYear = Math.max(latestYear, yearValue);
      const yearsForCustomer = customerYears.get(customer) ?? new Set<string>();
      yearsForCustomer.add(String(yearValue));
      customerYears.set(customer, yearsForCustomer);
      const details = customerDetails.get(customer) ?? { code: "", invoices: new Set<string>(), sales: 0, lastDate: "" };
      details.code = details.code || field(row, "CUSTOMER CODE", "Customer Code");
      details.invoices.add(filterValue(row, "SALES INVOICE", "Sales Invoice"));
      details.sales += num(row["NET AMOUNT"] ?? row["Net Amount"]);
      if (yearValue && field(row, "DATE", "Date") > details.lastDate) details.lastDate = field(row, "DATE", "Date");
      customerDetails.set(customer, details);
    });
    const referenceYear = yearSelections.length ? Math.max(...yearSelections.map(Number)) : latestYear;
    const referenceSalesByCustomer = new Map<string, number>();
    let referenceTotalSales = 0;
    matchingRows.forEach((row) => {
      if (Number(field(row, "DATE", "Date").slice(0, 4)) !== referenceYear) return;
      const sales = num(row["NET AMOUNT"] ?? row["Net Amount"]);
      const customer = filterValue(row, "CUSTOMER", "Customer name");
      referenceTotalSales += sales;
      referenceSalesByCustomer.set(customer, (referenceSalesByCustomer.get(customer) ?? 0) + sales);
    });
    let newCustomers = 0;
    let repeatedCustomers = 0;
    let pausedCustomers = 0;
    let newSales = 0;
    let repeatedSales = 0;
    const pausedDetails: PausedCustomerSummary[] = [];
    customerYears.forEach((salesYears, customer) => {
      const hasReferenceYearSales = salesYears.has(String(referenceYear));
      const hasPriorSales = [...salesYears].some((yearValue) => Number(yearValue) < referenceYear);
      if (!hasPriorSales && hasReferenceYearSales) { newCustomers += 1; newSales += referenceSalesByCustomer.get(customer) ?? 0; }
      else if (hasPriorSales && hasReferenceYearSales) { repeatedCustomers += 1; repeatedSales += referenceSalesByCustomer.get(customer) ?? 0; }
      else if (hasPriorSales && !hasReferenceYearSales) {
        pausedCustomers += 1;
        const details = customerDetails.get(customer);
        if (details) pausedDetails.push({ customer, code: details.code, invoices: details.invoices.size, sales: details.sales, pausedSince: details.lastDate });
      }
    });
    return { newCustomers, repeatedCustomers, pausedCustomers, newContribution: referenceTotalSales ? (newSales / referenceTotalSales) * 100 : 0, repeatedContribution: referenceTotalSales ? (repeatedSales / referenceTotalSales) * 100 : 0, pausedDetails: pausedDetails.sort((first, second) => second.sales - first.sales), referenceYear: referenceYear ? String(referenceYear) : "" };
  }, [customerType, filters, rows, selected, yearSelections]);

  const customerFocus = useMemo(() => {
    if (selected !== "customers" || filters.customer.length === 0) return null;
    const matchingRows = rows.filter((row) => {
      const date = field(row, "DATE", "Date");
      const type = field(row, "INVOICE TYPE", "Invoice Type") || "Product";
      return type === customerType
        && (yearSelections.length === 0 || yearSelections.includes(date.slice(0, 4)))
        && (month === "all" || date.slice(5, 7) === month)
        && (filters.agent.length === 0 || filters.agent.includes(filterValue(row, "SALESPERSON", "SALES PERSON")))
        && (filters.classification.length === 0 || filters.classification.includes(filterValue(row, "CLASSIFICATION TYPE", "Classification Type")))
        && (filters.product.length === 0 || filters.product.includes(filterValue(row, "PRODUCT", "Product")))
        && (filters.manufacturer.length === 0 || filters.manufacturer.includes(filterValue(row, "MANUFACTURER", "MANUFACTURE")))
        && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch")));
    });
    const selectedRows = matchingRows.filter((row) => filters.customer.includes(filterValue(row, "CUSTOMER", "Customer name")));
    const firstDate = selectedRows.map((row) => field(row, "DATE", "Date")).filter(Boolean).sort()[0] ?? "";
    const selectedSales = selectedRows.reduce((sum, row) => sum + num(row["NET AMOUNT"] ?? row["Net Amount"]), 0);
    const totalSales = matchingRows.reduce((sum, row) => sum + num(row["NET AMOUNT"] ?? row["Net Amount"]), 0);
    return { firstDate, contribution: totalSales ? (selectedSales / totalSales) * 100 : 0 };
  }, [customerType, filters, month, rows, selected, yearSelections]);

  const customerInvoiceTables = useMemo(() => {
    const invoices = { Product: new Map<string, InvoiceSummary>(), "Spare Parts": new Map<string, InvoiceSummary>() };
    if (selected !== "customers" || filters.customer.length === 0) return { product: [], spareParts: [] };
    rows.filter((row) => {
      const date = field(row, "DATE", "Date");
      const type = field(row, "INVOICE TYPE", "Invoice Type");
      return (type === "Product" || type === "Spare Parts") && (yearSelections.length === 0 || yearSelections.includes(date.slice(0, 4))) && (month === "all" || date.slice(5, 7) === month) && (filters.agent.length === 0 || filters.agent.includes(filterValue(row, "SALESPERSON", "SALES PERSON"))) && filters.customer.includes(filterValue(row, "CUSTOMER", "Customer name")) && (filters.classification.length === 0 || filters.classification.includes(filterValue(row, "CLASSIFICATION TYPE", "Classification Type"))) && (filters.product.length === 0 || filters.product.includes(filterValue(row, "PRODUCT", "Product"))) && (filters.manufacturer.length === 0 || filters.manufacturer.includes(filterValue(row, "MANUFACTURER", "MANUFACTURE"))) && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch")));
    }).forEach((row) => {
      const type = field(row, "INVOICE TYPE", "Invoice Type") as "Product" | "Spare Parts";
      const invoice = filterValue(row, "SALES INVOICE", "Sales Invoice");
      const current = invoices[type].get(invoice) ?? { invoice, date: field(row, "DATE", "Date"), customer: filterValue(row, "CUSTOMER", "Customer name"), quantity: 0, sales: 0 };
      current.quantity += num(row.QTY ?? row["Qty."] ?? row.Qty);
      current.sales += num(row["NET AMOUNT"] ?? row["Net Amount"]);
      invoices[type].set(invoice, current);
    });
    const sortInvoices = (invoiceMap: Map<string, InvoiceSummary>) => [...invoiceMap.values()].sort((first, second) => second.sales - first.sales);
    return { product: sortInvoices(invoices.Product), spareParts: sortInvoices(invoices["Spare Parts"]) };
  }, [filters, month, rows, selected, yearSelections]);

  const invoiceDetailRows = useMemo(() => {
    if (!selectedInvoice) return [];
    return rows.filter((row) => {
      const date = field(row, "DATE", "Date");
      return field(row, "INVOICE TYPE", "Invoice Type") === selectedInvoice.type && field(row, "SALES INVOICE", "Sales Invoice") === selectedInvoice.number && (yearSelections.length === 0 || yearSelections.includes(date.slice(0, 4))) && (month === "all" || date.slice(5, 7) === month) && (filters.agent.length === 0 || filters.agent.includes(filterValue(row, "SALESPERSON", "SALES PERSON"))) && (filters.customer.length === 0 || filters.customer.includes(filterValue(row, "CUSTOMER", "Customer name"))) && (filters.classification.length === 0 || filters.classification.includes(filterValue(row, "CLASSIFICATION TYPE", "Classification Type"))) && (filters.product.length === 0 || filters.product.includes(filterValue(row, "PRODUCT", "Product"))) && (filters.manufacturer.length === 0 || filters.manufacturer.includes(filterValue(row, "MANUFACTURER", "MANUFACTURE"))) && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch")));
    });
  }, [filters, month, rows, selectedInvoice, yearSelections]);
  const salesTeamBaseYear = yearSelections.length === 1 ? Number(yearSelections[0]) : Math.max(...yearSelections.map(Number), 0);
  const salesTeamYears = yearSelections.length > 1 ? [...yearSelections].map(Number).sort((first, second) => first - second) : [salesTeamBaseYear - 3, salesTeamBaseYear - 2, salesTeamBaseYear - 1, salesTeamBaseYear];
  const salesTeamHistory = useMemo(() => {
    const map = new Map<string, SalesTeamHistory>();
    rows.filter((row) => field(row, "INVOICE TYPE", "Invoice Type") === "Product" && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch"))) && (filters.agent.length === 0 || filters.agent.includes(filterValue(row, "SALESPERSON", "SALES PERSON")))).forEach((row) => {
      const agent = filterValue(row, "SALESPERSON", "SALES PERSON"); const rowYear = Number(field(row, "DATE", "Date").slice(0, 4));
      if (!salesTeamYears.includes(rowYear)) return;
      const current = map.get(agent) ?? { agent, salesByYear: {} }; current.salesByYear[String(rowYear)] = (current.salesByYear[String(rowYear)] ?? 0) + num(row["NET AMOUNT"] ?? row["Net Amount"]); map.set(agent, current);
    });
    return [...map.values()].sort((first, second) => salesTeamYears.reduce((sum, year) => sum + (second.salesByYear[String(year)] ?? 0) - (first.salesByYear[String(year)] ?? 0), 0));
  }, [filters.agent, filters.branch, rows, salesTeamYears]);
  const customerSalesBaseYear = yearSelections.length === 1 ? Number(yearSelections[0]) : Math.max(...yearSelections.map(Number), 0);
  const customerSalesYears = yearSelections.length > 1 ? [...yearSelections].map(Number).sort((first, second) => first - second) : [customerSalesBaseYear - 3, customerSalesBaseYear - 2, customerSalesBaseYear - 1, customerSalesBaseYear];
  const customerSalesHistory = useMemo(() => {
    const map = new Map<string, CustomerSalesHistory>();
    rows.filter((row) => field(row, "INVOICE TYPE", "Invoice Type") === customerType && (filters.product.length === 0 || filters.product.includes(filterValue(row, "PRODUCT", "Product"))) && (filters.manufacturer.length === 0 || filters.manufacturer.includes(filterValue(row, "MANUFACTURER", "MANUFACTURE"))) && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch"))) && (month === "all" || field(row, "DATE", "Date").slice(5, 7) === month)).forEach((row) => {
      const customer = filterValue(row, "CUSTOMER", "Customer name");
      const code = field(row, "CUSTOMER CODE", "Customer Code");
      const yearValue = field(row, "DATE", "Date").slice(0, 4);
      if (!customerSalesYears.includes(Number(yearValue))) return;
      const current = map.get(customer) ?? { customer, code, salesByYear: {}, products: [], branches: [] };
      current.code = current.code || code;
      current.salesByYear[yearValue] = (current.salesByYear[yearValue] ?? 0) + num(row["NET AMOUNT"] ?? row["Net Amount"]);
      const product = filterValue(row, "PRODUCT", "Product"); const branch = filterValue(row, "BRANCH", "Branch");
      if (!current.products?.includes(product)) current.products?.push(product);
      if (!current.branches?.includes(branch)) current.branches?.push(branch);
      map.set(customer, current);
    });
    return [...map.values()].sort((first, second) => customerSalesYears.reduce((sum, yearValue) => sum + (second.salesByYear[String(yearValue)] ?? 0) - (first.salesByYear[String(yearValue)] ?? 0), 0));
  }, [customerSalesYears, customerType, filters.branch, filters.manufacturer, filters.product, month, rows]);
  useEffect(() => {
    if (typeof document === "undefined" || loading) return;
    document.body.dataset.factoryosReport = JSON.stringify({
      title: menu.find((item) => item.id === selected)?.label ?? "Reports",
      selected,
      year,
      month,
      customerType,
      total: report.total,
      invoices: report.invoices,
      customers: report.customers,
      quantity: report.quantity,
      trend: report.trend,
      topCustomers: report.topCustomerDetails,
      topProducts: report.productDetails,
      topInvoices: report.topInvoices,
      branches: report.branchDetails,
      classifications: report.classifications,
      engineers: report.engineers,
      salesTeam: salesTeamHistory,
    });
    return () => { delete document.body.dataset.factoryosReport; };
  }, [customerType, loading, month, report, salesTeamHistory, selected, year]);
  const allCustomerSalesHistory = useMemo(() => {
    const map = new Map<string, CustomerSalesHistory>();
    rows.filter((row) => field(row, "INVOICE TYPE", "Invoice Type") === customerType && (filters.product.length === 0 || filters.product.includes(filterValue(row, "PRODUCT", "Product"))) && (filters.manufacturer.length === 0 || filters.manufacturer.includes(filterValue(row, "MANUFACTURER", "MANUFACTURE"))) && (filters.branch.length === 0 || filters.branch.includes(filterValue(row, "BRANCH", "Branch"))) && (month === "all" || field(row, "DATE", "Date").slice(5, 7) === month)).forEach((row) => {
      const customer = filterValue(row, "CUSTOMER", "Customer name");
      const code = field(row, "CUSTOMER CODE", "Customer Code");
      const yearValue = field(row, "DATE", "Date").slice(0, 4);
      if (!customerSalesYears.includes(Number(yearValue))) return;
      const current = map.get(customer) ?? { customer, code, salesByYear: {} };
      current.code = current.code || code;
      current.salesByYear[yearValue] = (current.salesByYear[yearValue] ?? 0) + num(row["NET AMOUNT"] ?? row["Net Amount"]);
      map.set(customer, current);
    });
    return [...map.values()].sort((first, second) => customerSalesYears.reduce((sum, yearValue) => sum + (second.salesByYear[String(yearValue)] ?? 0) - (first.salesByYear[String(yearValue)] ?? 0), 0));
  }, [customerSalesYears, customerType, filters.branch, filters.manufacturer, filters.product, month, rows]);
  const allCustomerRows = useMemo(() => {
    const map = new Map<string, { customer: string; invoices: Set<string>; quantity: number; sales: number }>();
    rows.filter((row) => field(row, "INVOICE TYPE", "Invoice Type") === customerType && (yearSelections.length === 0 || yearSelections.includes(field(row, "DATE", "Date").slice(0, 4))) && (month === "all" || field(row, "DATE", "Date").slice(5, 7) === month)).forEach((row) => {
      const customer = filterValue(row, "CUSTOMER", "Customer name"); const current = map.get(customer) ?? { customer, invoices: new Set<string>(), quantity: 0, sales: 0 }; const invoice = field(row, "SALES INVOICE", "Sales Invoice"); if (invoice) current.invoices.add(invoice); current.quantity += num(row.QTY ?? row["Qty."] ?? row.Qty); current.sales += num(row["NET AMOUNT"] ?? row["Net Amount"]); map.set(customer, current);
    });
    return [...map.values()].map((item) => ({ customer: item.customer, invoices: item.invoices.size, quantity: item.quantity, sales: item.sales })).sort((first, second) => second.sales - first.sales);
  }, [customerType, month, rows, year, yearSelections]);
  const visibleAllCustomers = allCustomerRows.filter((item) => item.customer.toLowerCase().includes(customerTableSearch.toLowerCase().trim()));
  const years = [...new Set(rows.filter((row) => field(row, "INVOICE TYPE", "Invoice Type") === (selected === "customers" || selected === "branches" ? customerType : selected === "spare-sales" || selected === "spare-parts" ? "Spare Parts" : "Product")).map((row) => field(row, "DATE", "Date").slice(0, 4)).filter(Boolean))].sort((first, second) => second.localeCompare(first));
  const active = menu.find((item) => item.id === selected) ?? menu[0]; const isSpareReport = selected === "spare-sales" || selected === "spare-parts";
  const filterLabels: Array<[keyof Filters, string]> = [["agent", "Sales Agent"], ["customer", "Customer"], ["branch", "Branch"], ["classification", "Classification Type"], ["product", "Product"], ["manufacturer", "Manufacturer"]];
  const chart = (data: Datum[], color: string, labelWidth = 155, leftMargin = 8, tickSize = 10) => { const total = data.reduce((sum, entry) => sum + Number(entry.value), 0) || 1; return <ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ left: leftMargin, right: 96 }}><CartesianGrid stroke="#ffffff12" horizontal={false} /><XAxis type="number" hide /><YAxis type="category" dataKey="name" width={labelWidth} tick={{ fill: "#94a3b8", fontSize: tickSize }} /><Tooltip formatter={(value) => chartAmount(Number(value))} /><Bar dataKey="value" fill={color} radius={[0, 6, 6, 0]}><LabelList dataKey="value" position="right" formatter={(value) => chartAmount(Number(value))} fill="#94a3b8" fontSize={10} /><LabelList dataKey="value" position="insideRight" formatter={(value) => `${((Number(value) / total) * 100).toFixed(0)}%`} fill="#07130e" fontSize={10} fontWeight={700} /></Bar></BarChart></ResponsiveContainer>; };
  const stats = [{ label: "Net sales", display: money(report.total), icon: CircleDollarSign }, { label: "Invoices", display: report.invoices.toLocaleString(), icon: FileText }, { label: "Customers", display: report.customers.toLocaleString(), icon: Users }, { label: "Quantity", display: report.quantity.toLocaleString(), icon: ShoppingCart }];
  const trendTotal = report.trend.reduce((sum, entry) => sum + Number(entry.sales), 0) || 1;

  const exportPdf = async () => {
    if (pdfExporting) return;
    setPdfExporting(true);
    try {
      const params = new URLSearchParams({ selected, year, month, customerType });
      filters.agent.forEach((value) => params.append("agent", value)); filters.customer.forEach((value) => params.append("customer", value)); filters.classification.forEach((value) => params.append("classification", value)); filters.product.forEach((value) => params.append("product", value)); filters.manufacturer.forEach((value) => params.append("manufacturer", value));
      const response = await fetch(`/api/reports/pdf?${params.toString()}`);
      if (!response.ok) throw new Error((await response.text()) || "Unable to export PDF.");
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `FactoryOS-${active.label.replace(/[^a-z0-9]+/gi, "-")}-${new Date().toISOString().slice(0, 10)}.pdf`; link.click(); URL.revokeObjectURL(url);
    } catch (exportError) { setError(exportError instanceof Error ? exportError.message : "Unable to export PDF."); } finally { setPdfExporting(false); }
  };

  const exportPpt = async () => {
    if (pptExporting) return;
    setPptExporting(true);
    try {
      const params = new URLSearchParams({ selected, year, month, customerType });
      filters.agent.forEach((value) => params.append("agent", value)); filters.customer.forEach((value) => params.append("customer", value)); filters.classification.forEach((value) => params.append("classification", value)); filters.product.forEach((value) => params.append("product", value)); filters.manufacturer.forEach((value) => params.append("manufacturer", value)); filters.branch.forEach((value) => params.append("branch", value));
      const response = await fetch(`/api/reports/pptx?${params.toString()}`);
      if (!response.ok) throw new Error((await response.text()) || "Unable to generate PowerPoint.");
      const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `FactoryOS-${active.label.replace(/[^a-z0-9]+/gi, "-")}-${new Date().toISOString().slice(0, 10)}.pptx`; link.click(); URL.revokeObjectURL(url);
    } catch (exportError) { setError(exportError instanceof Error ? exportError.message : "Unable to generate PowerPoint."); } finally { setPptExporting(false); }
  };

  return <main className="min-h-screen bg-[#07130e] text-white"><header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#0b1712]/95 px-4 py-3 backdrop-blur-xl md:px-7"><div className="mx-auto flex max-w-[1800px] flex-wrap items-center gap-3"><div className="flex shrink-0 flex-col items-center gap-2"><button onClick={() => router.push("/modules")} className="flex shrink-0 items-center gap-2 text-sm text-slate-400 hover:text-white"><ArrowLeft size={17} /> Exit</button><button onClick={() => void load()} className="flex h-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#101c18] px-3 text-slate-400 hover:bg-white/10" aria-label="Refresh reports"><RefreshCw size={16} className={loading ? "animate-spin" : ""} /></button></div><div className="grid min-w-0 flex-1 gap-2"><div className="flex flex-wrap items-center justify-start gap-2">{filterLabels.filter(([key]) => (selected === "customers" ? (key === "customer" || key === "branch") : selected === "branches" ? key !== "agent" : selected === "sales-team" ? (key === "agent" || key === "branch") : !isSpareReport || key !== "agent") && key !== "agent" && key !== "customer").map(([key, label]) => <SearchableMultiFilter key={key} options={available[key]} value={filters[key]} label={label} onChange={(value) => setFilters((current) => ({ ...current, [key]: value }))} />)}<>{(selected === "customers" || selected === "branches") && <SearchableDropdown options={["Product", "Spare Parts"]} value={customerType} label="Products / Spare Parts" onChange={(value) => setCustomerType(value as "Product" | "Spare Parts")} />}</>{selected !== "sales-team" ? <><SearchableMultiFilter options={years} value={yearSelections} label="year" onChange={setYearSelections} /><SearchableDropdown options={months} value={month} label="month" onChange={setMonth} /></> : <SearchableMultiFilter options={years} value={yearSelections} label="year" onChange={setYearSelections} />}</div><div className="flex flex-wrap items-center justify-start gap-2">{filterLabels.filter(([key]) => (selected === "customers" ? (key === "customer" || key === "branch") : selected === "branches" ? key !== "agent" : selected === "sales-team" ? (key === "agent" || key === "branch") : !isSpareReport || key !== "agent") && (key === "agent" || key === "customer")).map(([key, label]) => <SearchableMultiFilter key={key} options={available[key]} value={filters[key]} label={label} onChange={(value) => setFilters((current) => ({ ...current, [key]: value }))} />)}</div></div></div></header>{allCustomersOpen && selected === "customers" && <div className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-sm" onClick={() => setAllCustomersOpen(false)}><aside className="absolute bottom-0 right-0 top-0 flex w-[min(760px,100vw)] flex-col border-l border-white/10 bg-[#0b1913] shadow-2xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="All customers"><div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div><p className="text-xs uppercase tracking-widest text-emerald-400">Customers</p><h2 className="mt-1 text-xl font-semibold">All Customers</h2></div><button onClick={() => setAllCustomersOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close customers"><X size={19} /></button></div><div className="grid grid-cols-1 gap-2 border-b border-white/10 p-5 sm:grid-cols-[minmax(0,1fr)_160px_140px_140px]"><div className="flex items-center rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5"><Search size={15} className="mr-2 text-slate-500" /><input value={customerTableSearch} onChange={(event) => setCustomerTableSearch(event.target.value)} placeholder="Search customers..." className="min-w-0 flex-1 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-500" /></div><select value={customerType} onChange={(event) => setCustomerType(event.target.value as "Product" | "Spare Parts")} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300"><option value="Product">Products</option><option value="Spare Parts">Spare Parts</option></select><select value={year} onChange={(event) => setYearSelections([event.target.value])} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300"><option value="all">All years</option>{years.map((value) => <option key={value}>{value}</option>)}</select><select value={month} onChange={(event) => setMonth(event.target.value)} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300"><option value="all">All months</option>{months.map((value) => <option key={value}>{value}</option>)}</select></div><div className="min-h-0 flex-1 overflow-auto p-5"><table className="w-full min-w-[520px] text-left text-sm"><thead className="sticky top-0 bg-[#0b1913] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-3 py-3">Customer</th><th className="px-3 py-3 text-right">Invoices</th><th className="px-3 py-3 text-right">Quantity</th><th className="px-3 py-3 text-right">Net Sales</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{visibleAllCustomers.map((item) => <tr key={item.customer} className="hover:bg-white/[0.03]"><td className="max-w-[330px] truncate px-3 py-3 text-slate-200" title={item.customer}>{item.customer}</td><td className="px-3 py-3 text-right tabular-nums text-slate-300">{item.invoices.toLocaleString()}</td><td className="px-3 py-3 text-right tabular-nums text-slate-300">{item.quantity.toLocaleString()}</td><td className="whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums text-emerald-300">{money(item.sales)}</td></tr>)}{!visibleAllCustomers.length && <tr><td colSpan={4} className="px-3 py-12 text-center text-slate-500">No customers found.</td></tr>}</tbody></table></div></aside></div>}{pausedCustomersOpen && selected === "customers" && <div className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-sm" onClick={() => setPausedCustomersOpen(false)}><aside className="absolute bottom-0 right-0 top-0 flex w-[min(900px,100vw)] flex-col border-l border-white/10 bg-[#0b1913] shadow-2xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Paused customers"><div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div><p className="text-xs uppercase tracking-widest text-amber-400">Customer status</p><h2 className="mt-1 text-xl font-semibold">Paused Customers{customerLifecycle.referenceYear ? ` (${customerLifecycle.referenceYear})` : ""}</h2></div><button onClick={() => setPausedCustomersOpen(false)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close paused customers"><X size={19} /></button></div><div className="border-b border-white/10 p-5"><div className="flex items-center rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5"><Search size={15} className="mr-2 text-slate-500" /><input value={pausedCustomerSearch} onChange={(event) => setPausedCustomerSearch(event.target.value)} placeholder="Search paused customers..." className="min-w-0 flex-1 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-500" />{pausedCustomerSearch && <button type="button" onClick={() => setPausedCustomerSearch("")} className="text-slate-500 hover:text-white" aria-label="Clear paused customer search"><X size={14} /></button>}</div></div><div className="min-h-0 flex-1 overflow-auto p-5"><table className="w-full min-w-[720px] text-left text-sm"><thead className="sticky top-0 bg-[#0b1913] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-3 py-3">Customer</th><th className="px-3 py-3">Code</th><th className="px-3 py-3 text-right">Invoices</th><th className="px-3 py-3 text-right">Net Sales</th><th className="px-3 py-3 text-right">Paused Since</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{customerLifecycle.pausedDetails.filter((item) => { const query = pausedCustomerSearch.trim().toLowerCase(); return !query || item.customer.toLowerCase().includes(query) || item.code.toLowerCase().includes(query); }).map((item) => <tr key={item.customer} className="hover:bg-white/[0.03]"><td className="max-w-[360px] truncate px-3 py-3 text-slate-200" title={item.customer}>{item.customer}</td><td className="px-3 py-3 text-slate-400">{item.code || "-"}</td><td className="px-3 py-3 text-right tabular-nums text-slate-300">{item.invoices.toLocaleString()}</td><td className="px-3 py-3 text-right font-semibold tabular-nums text-amber-300">{money(item.sales)}</td><td className="whitespace-nowrap px-3 py-3 text-right text-slate-300">{item.pausedSince || "-"}</td></tr>)}{!customerLifecycle.pausedDetails.some((item) => { const query = pausedCustomerSearch.trim().toLowerCase(); return !query || item.customer.toLowerCase().includes(query) || item.code.toLowerCase().includes(query); }) && <tr><td colSpan={5} className="px-3 py-12 text-center text-slate-500">No paused customers found.</td></tr>}</tbody></table></div></aside></div>}<div ref={reportRef} data-report-ready={loading ? "false" : "true"} className="mx-auto grid max-w-[1800px] grid-cols-1 gap-5 p-4 md:p-7 lg:grid-cols-[250px_minmax(0,1fr)]"><div className="relative z-10 flex h-fit flex-col gap-4 self-start lg:sticky lg:top-24"><aside className="relative h-fit rounded-2xl border border-white/[0.08] bg-white/[0.025] p-3 lg:sticky lg:top-24"><p className="px-3 py-3 text-xs font-bold uppercase tracking-[0.2em] text-emerald-400">Reports overview</p><nav className="grid grid-cols-2 gap-2 lg:grid-cols-1">{menu.map((item) => { const Icon = item.icon; return <button key={item.id} onClick={() => { setSelected(item.id); setYearSelections([String(new Date().getFullYear())]); setMonth("all"); }} className={`rounded-xl p-3 text-left ${selected === item.id ? "bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/30" : "text-slate-400 hover:bg-white/[0.05] hover:text-white"}`}><span className="flex items-center gap-3"><Icon size={16} /><span className="text-xs font-semibold">{item.label}</span><ChevronRight size={14} className="ml-auto hidden lg:block" /></span></button>; })}</nav></aside><div className="relative z-0 flex shrink-0 flex-col gap-2"><button onClick={() => void exportPdf()} disabled={pdfExporting} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-sky-400/25 bg-sky-400/10 px-3 text-sky-200 hover:bg-sky-400/20 disabled:cursor-wait disabled:opacity-60" aria-label="Export report as PDF"><Download size={16} />{pdfExporting ? "Exporting..." : "Export PDF"}</button><button onClick={() => void exportPpt()} disabled={pptExporting || pdfExporting} className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 text-emerald-200 hover:bg-emerald-400/20 disabled:cursor-wait disabled:opacity-60" aria-label="Generate report PowerPoint"><FileText size={16} />{pptExporting ? "Generating..." : "Generate PPT"}</button></div></div><section className="min-w-0"><div className="mb-6 flex items-center justify-between gap-4"><h1 className="text-3xl font-semibold md:text-4xl">{active.label}</h1>{selected === "customers" && <button onClick={() => setAllCustomersOpen(true)} className="rounded-xl border border-sky-400/25 bg-sky-400/10 px-4 py-2.5 text-sm font-semibold text-sky-200 transition hover:bg-sky-400/20">All Customers</button>}</div>{error && <div className="mb-5 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">{error}</div>}{(loading || backgroundLoading) && <div className="mb-5 rounded-2xl border border-white/[0.08] bg-white/[0.025]"><LoadingState label={loading ? "Loading current-year data" : "Loading historical data"} percent={loadProgress} /></div>}{selected === "branches" && <BranchesOverview branches={report.branchDetails} trend={report.branchTrend} names={report.branchNames} />}{selected === "sales-team" && <SalesTeamHistoryTable agents={salesTeamHistory} years={salesTeamYears} />}<div className="grid grid-cols-2 gap-3 xl:grid-cols-5">{stats.filter(({ label }) => !(selected === "branches" || selected === "sales-team" || (selected === "customers" && filters.customer.length > 0 && label === "Customers"))).map(({ label, display, icon: Icon }) => <motion.div key={label} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"><div className="flex justify-between text-xs text-slate-500">{label}<Icon size={16} className="text-emerald-300" /></div><p className="mt-4 text-xl font-semibold">{loading ? "..." : display}</p></motion.div>)}{selected === "customers" && customerFocus && <><div className="rounded-2xl border border-violet-400/20 bg-violet-400/[0.06] p-4"><p className="text-xs text-slate-400">Customer since</p><p className="mt-4 text-xl font-semibold text-violet-300">{customerFocus.firstDate || "-"}</p></div><div className="rounded-2xl border border-cyan-400/20 bg-cyan-400/[0.06] p-4"><p className="text-xs text-slate-400">Sales contributed</p><p className="mt-4 text-xl font-semibold text-cyan-300">{customerFocus.contribution.toFixed(1)}%</p></div></>}</div>{selected === "customers" && filters.customer.length === 0 && <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"><div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-4"><div className="flex items-center justify-between gap-4"><div><p className="text-xs text-slate-400">New customers{customerLifecycle.referenceYear ? ` (${customerLifecycle.referenceYear})` : ""}</p><p className="mt-2 text-2xl font-semibold text-emerald-300">{loading ? "..." : customerLifecycle.newCustomers.toLocaleString()}</p></div><div className="text-right"><p className="text-xs uppercase tracking-wide text-slate-400">Sales contribution</p><p className="mt-1 text-2xl font-bold text-emerald-300">{loading ? "..." : `${customerLifecycle.newContribution.toFixed(1)}%`}</p></div></div></div><div className="rounded-2xl border border-sky-400/20 bg-sky-400/[0.06] p-4"><div className="flex items-center justify-between gap-4"><div><p className="text-xs text-slate-400">Repeated customers{customerLifecycle.referenceYear ? ` (${customerLifecycle.referenceYear})` : ""}</p><p className="mt-2 text-2xl font-semibold text-sky-300">{loading ? "..." : customerLifecycle.repeatedCustomers.toLocaleString()}</p></div><div className="text-right"><p className="text-xs uppercase tracking-wide text-slate-400">Sales contribution</p><p className="mt-1 text-2xl font-bold text-sky-300">{loading ? "..." : `${customerLifecycle.repeatedContribution.toFixed(1)}%`}</p></div></div></div><div className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] p-4"><div className="flex items-center justify-between gap-4"><div><p className="text-xs text-slate-400">Paused customers{customerLifecycle.referenceYear ? ` (${customerLifecycle.referenceYear})` : ""}</p><p className="mt-2 text-2xl font-semibold text-amber-300">{loading ? "..." : customerLifecycle.pausedCustomers.toLocaleString()}</p></div><button type="button" onClick={() => setPausedCustomersOpen(true)} className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-300/20">View</button></div></div></div>}{selected === "product-sales" && <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"><div className="rounded-2xl xl:col-span-2 border border-white/[0.08] bg-white/[0.025] p-4"><p className="text-xs text-slate-500">Body classification sales</p><p className="mt-4 text-xl font-semibold text-emerald-300">{loading ? "..." : money(report.classificationBody)}</p></div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 xl:col-span-2"><p className="text-xs text-slate-500">Commercial classification sales</p><p className="mt-4 text-xl font-semibold text-sky-300">{loading ? "..." : money(report.classificationCommercial)}</p></div></div>}{selected === "spare-sales" && <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 xl:col-span-2"><p className="text-xs text-slate-500">Spare Parts classification sales</p><p className="mt-4 text-xl font-semibold text-emerald-300">{loading ? "..." : money(report.classificationSpareParts)}</p></div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 xl:col-span-2"><p className="text-xs text-slate-500">Commercial classification sales</p><p className="mt-4 text-xl font-semibold text-sky-300">{loading ? "..." : money(report.classificationCommercial)}</p></div></div>}<div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">{selected === "customers" && filters.customer.length === 0 && <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 xl:col-span-2"><h2>Top 20 Customers by Net Sales</h2><div className="mt-4 h-[560px]">{chart(report.topCustomers, "#38bdf8", 480, 8, 12)}</div></div>}{selected === "customers" && filters.customer.length === 0 && <CustomerSalesHistorySection customers={customerSalesHistory} years={customerSalesYears} view={customerView} onViewChange={setCustomerView} options={available.customer} selectedCustomer={customerGraphCustomer} onCustomerChange={setCustomerGraphCustomer} />}{selected === "customers" && filters.customer.length === 0 && <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 xl:col-span-2"><h2>New Customer Onboarding</h2><div className="mt-4 h-[360px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={report.customerOnboarding} margin={{ top: 28, right: 24, left: 12, bottom: 12 }}><CartesianGrid stroke="#ffffff12" vertical={false} /><XAxis dataKey="name" tick={{ fill: "#94a3b8", fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fill: "#94a3b8", fontSize: 11 }} /><Tooltip formatter={(value) => [`${Number(value)} customers`, "New customers"]} /><Bar dataKey="value" fill="#38bdf8" radius={[6, 6, 0, 0]}><LabelList dataKey="value" position="top" fill="#94a3b8" fontSize={11} /></Bar></BarChart></ResponsiveContainer></div></div>}{selected === "customers" && filters.customer.length > 0 && <><InvoiceTable title="Sales Invoices for Selected Customer" invoices={customerInvoiceTables.product} onSelect={(invoice) => setSelectedInvoice({ number: invoice.invoice, type: "Product" })} /><InvoiceTable title="Spare Parts Sales Invoices for Selected Customer" invoices={customerInvoiceTables.spareParts} onSelect={(invoice) => setSelectedInvoice({ number: invoice.invoice, type: "Spare Parts" })} /></>}{selected !== "customers" && selected !== "branches" && selected !== "sales-team" && <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 xl:col-span-2"><h2>Sales trend</h2><div className="mt-4 h-[320px]"><ResponsiveContainer width="100%" height="100%"><BarChart data={report.trend} margin={{ top: 42, right: 24, left: 48, bottom: 8 }}><CartesianGrid stroke="#ffffff12" vertical={false} /><XAxis dataKey="month" /><YAxis tickFormatter={(value) => chartAmount(Number(value))} /><Tooltip formatter={(value) => chartAmount(Number(value))} /><Bar dataKey="sales" radius={[6, 6, 0, 0]}>{report.trend.map((entry, index) => <Cell key={`trend-bar-${index}`} fill={trendBarColor(Number(entry.sales), Math.max(...report.trend.map((item) => Number(item.sales)), 1))} />)}<LabelList dataKey="sales" position="top" formatter={(value) => chartAmount(Number(value))} fill="#94a3b8" fontSize={11} /><LabelList dataKey="sales" position="insideTop" formatter={(value) => `${((Number(value) / trendTotal) * 100).toFixed(0)}%`} fill="#07130e" fontSize={11} fontWeight={700} /></Bar></BarChart></ResponsiveContainer></div></div>}{isSpareReport && <InvoiceTable title="Top 10 Spare Parts Invoices by Net Sales" invoices={report.topInvoices} onSelect={(invoice) => setSelectedInvoice({ number: invoice.invoice, type: "Spare Parts" })} />}{(isSpareReport || selected === "product-sales") && <TopCustomersTable customers={report.topCustomerDetails} totalSales={report.total} />}{selected !== "customers" && selected !== "branches" && selected !== "sales-team" && <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><h2>Top branches</h2><div className="mt-4 h-[280px]">{chart(report.branches, "#38bdf8")}</div></div>}{filters.classification.length !== 1 && selected !== "customers" && selected !== "branches" && selected !== "sales-team" && <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><h2>Classification Type</h2><div className="mt-4 h-[280px]">{chart(report.classifications, "#fbbf24")}</div></div>}{selected !== "customers" && selected !== "branches" && selected !== "sales-team" && !isSpareReport && <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 xl:col-span-2"><h2>Top Products by Net Sales</h2><div className="mt-4 h-[360px]">{chart(report.products, "#34d399", 360, 12, 10)}</div><div className="mt-5 overflow-x-auto rounded-xl border border-white/[0.08]"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">#</th><th className="px-4 py-3">Product Name</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Net Sales</th><th className="px-4 py-3 text-right">Running Total</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{report.productDetails.map((product, index, products) => <tr key={`${product.code}-${product.name}`}><td className="px-4 py-3 text-slate-500">{index + 1}</td><td className="max-w-[360px] truncate px-4 py-3 font-medium text-slate-200" title={product.name}>{product.name}</td><td className="px-4 py-3 text-right tabular-nums text-slate-300">{product.quantity.toLocaleString()}</td><td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-300">{money(product.sales)}</td><td className="px-4 py-3 text-right font-semibold tabular-nums text-sky-300">{money(products.slice(0, index + 1).reduce((sum, item) => sum + item.sales, 0))}</td></tr>)}</tbody></table></div></div>}{selected !== "customers" && selected !== "branches" && selected !== "sales-team" && !isSpareReport && <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5 xl:col-span-2"><h2>Sales Engineer Performance</h2><div className="mt-4 h-[300px]">{chart(report.engineers, "#a78bfa")}</div></div>}</div></section></div>{selectedInvoice && <InvoiceDetailModal invoice={selectedInvoice} rows={invoiceDetailRows} onClose={() => setSelectedInvoice(null)} />}</main>;
}
