"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileSpreadsheet, RefreshCw, Search, Upload, X } from "lucide-react";
import * as XLSX from "xlsx";
import { createSupabaseBrowserClient } from "../../lib/supabase/client";

type ReturnRow = {
  DATE: string;
  "SALES INVOICE": string;
  "CUSTOMER CODE": string;
  "Customer name": string;
  "PRODUCT CODE": string;
  PRODUCT: string;
  QTY: number;
  GROSS: number;
  "ACC NO": string;
  BRANCH: string;
  "RETURN TYPE": "Sales Return";
};
type PendingImport = { rows: ReturnRow[]; duplicateNumbers: string[]; replacingCount: number };

const PAGE_SIZE = 1000;
const money = (value: number) => "SAR " + new Intl.NumberFormat("en-AE", { maximumFractionDigits: 2 }).format(value || 0);
const text = (value: unknown) => value === null || value === undefined ? "" : String(value).trim();
const numberValue = (value: unknown) => Number(String(value ?? "").replace(/,/g, "")) || 0;
const databaseError = (error: unknown, fallback: string) => {
  const message = error && typeof error === "object" && "message" in error ? String((error as { message?: unknown }).message ?? "") : error instanceof Error ? error.message : "";
  if (/sales_return_rows|relation .* does not exist|schema cache/i.test(message)) return "Sales Return database is not initialized. Run the sales_return_rows SQL from supabase/schema.sql in Supabase SQL Editor, then refresh this page.";
  return message || fallback;
};

function normalizeDate(value: unknown) {
  const raw = text(value);
  if (!raw) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.getFullYear() + "-" + String(parsed.getMonth() + 1).padStart(2, "0") + "-" + String(parsed.getDate()).padStart(2, "0");
}

function parseRows(rawRows: Record<string, unknown>[]) {
  return rawRows.map((row) => ({
    DATE: normalizeDate(row.Date ?? row.DATE),
    "SALES INVOICE": text(row["S. Inv.#"] ?? row["SALES INVOICE"] ?? row["Sales Invoice"]),
    "CUSTOMER CODE": text(row["Customer Code"]),
    "Customer name": text(row["Customer name"]),
    "PRODUCT CODE": text(row["Product Code"]),
    PRODUCT: text(row.Product),
    QTY: numberValue(row["Qty."] ?? row.QTY),
    GROSS: numberValue(row.Gross ?? row.GROSS),
    "ACC NO": text(row["Acc No"]),
    BRANCH: text(row.Branch),
    "RETURN TYPE": "Sales Return" as const,
  })).filter((row) => row["SALES INVOICE"] && row.DATE);
}

export default function SalesReturns({ yearFilter, monthFilter }: { yearFilter: string; monthFilter: string }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [rows, setRows] = useState<ReturnRow[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);

  const loadRows = async () => {
    setLoading(true);
    const { count, error: countError } = await supabase.from("sales_return_rows").select("id", { count: "exact", head: true });
    if (countError) { setError(databaseError(countError, "Unable to load sales return data.")); setLoading(false); return; }
    const offsets = Array.from({ length: Math.ceil((count ?? 0) / PAGE_SIZE) }, (_, index) => index * PAGE_SIZE);
    const results = await Promise.all(offsets.map((offset) => supabase.from("sales_return_rows").select("row_data").order("created_at", { ascending: true }).range(offset, offset + PAGE_SIZE - 1)));
    const failed = results.find((result) => result.error);
    if (failed?.error) { setError(databaseError(failed.error, "Unable to load sales return data.")); setLoading(false); return; }
    setRows(results.flatMap((result) => (result.data ?? []).map((record) => record.row_data as ReturnRow)));
    setError("");
    setLoading(false);
  };

  useEffect(() => { void loadRows(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const visibleRows = useMemo(() => rows.filter((row) => {
    const query = search.trim().toLowerCase();
    return (yearFilter === "all" || row.DATE.startsWith(yearFilter + "-"))
      && (monthFilter === "all" || row.DATE.slice(5, 7) === monthFilter)
      && (!query || Object.values(row).some((value) => String(value).toLowerCase().includes(query)));
  }), [monthFilter, rows, search, yearFilter]);

  const overview = useMemo(() => ({
    invoices: new Set(visibleRows.map((row) => row["SALES INVOICE"])).size,
    customers: new Set(visibleRows.map((row) => row["Customer name"])).size,
    gross: visibleRows.reduce((sum, row) => sum + row.GROSS, 0),
    quantity: visibleRows.reduce((sum, row) => sum + row.QTY, 0),
  }), [visibleRows]);

  const downloadSample = () => {
    const headers = ["Date", "S. Inv.#", "Customer Code", "Customer name", "Product Code", "Product", "Qty.", "Gross", "Acc No", "Branch"];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([headers, ["2025-01-02", "Spr:R-JSP-C-00562", "1201031033", "Customer name", "SP-2916124-Q402", "Product name", 1, 120, "4101013001", "Jeddah"]]), "Sales Return");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([{ FIELD: "Date", DETAILS: "Required; use YYYY-MM-DD" }, { FIELD: "S. Inv.#", DETAILS: "Required; sales return invoice number" }, { FIELD: "Qty.", DETAILS: "Returned quantity" }, { FIELD: "Gross", DETAILS: "Returned gross amount" }]), "Instructions");
    XLSX.writeFile(workbook, "FactoryOS-Sales-Return-Sample.xlsx");
  };

  const commitImport = async (imported: ReturnRow[], duplicateNumbers: string[]) => {
    if (duplicateNumbers.length) {
      const { error: deleteError } = await supabase.from("sales_return_rows").delete().in("return_number", duplicateNumbers);
      if (deleteError) throw deleteError;
    }
    const { error: insertError } = await supabase.from("sales_return_rows").insert(imported.map((row) => ({ return_number: row["SALES INVOICE"], row_data: row })));
    if (insertError) throw insertError;
    await loadRows();
    setPendingImport(null);
  };

  const uploadFile = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!worksheet) throw new Error("The selected workbook has no readable worksheet.");
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1, defval: "" });
      const headerIndex = matrix.findIndex((row) => row.some((cell) => text(cell).toLowerCase() === "s. inv.#"));
      if (headerIndex < 0) throw new Error("Sales return header row not found. Use the sample format.");
      const headers = matrix[headerIndex].map((cell) => text(cell));
      const rawRows = matrix.slice(headerIndex + 1).filter((row) => row.some((cell) => text(cell))).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
      const imported = parseRows(rawRows);
      if (!imported.length) throw new Error("No sales return rows found.");
      const returnNumbers = [...new Set(imported.map((row) => row["SALES INVOICE"]))];
      const { data: existingRows, error: existingError } = await supabase.from("sales_return_rows").select("return_number").in("return_number", returnNumbers);
      if (existingError) throw existingError;
      const duplicateNumbers = [...new Set((existingRows ?? []).map((row) => text(row.return_number)).filter(Boolean))];
      if (duplicateNumbers.length) {
        setPendingImport({ rows: imported, duplicateNumbers, replacingCount: (existingRows ?? []).length });
      } else {
        await commitImport(imported, []);
      }
    } catch (uploadError) {
      setError(databaseError(uploadError, "Unable to import sales return data."));
    } finally {
      setUploading(false);
    }
  };

  return <div className="w-full min-w-0 space-y-5 text-white">
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <div><h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Sales Return</h1><p className="mt-1 text-sm text-slate-500">Separate sales-return records</p></div>
      <div className="flex flex-wrap items-center gap-3">
        <label className={"flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-medium text-[#07130d] transition hover:bg-emerald-300 " + (uploading ? "pointer-events-none opacity-60" : "")}><Upload size={17} />{uploading ? "Importing..." : "Import Excel"}<input type="file" accept=".xlsx,.xls" className="hidden" disabled={uploading} onChange={(event) => { void uploadFile(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
        <button type="button" onClick={downloadSample} className="flex items-center gap-2 rounded-xl border border-sky-400/25 bg-sky-400/10 px-4 py-2.5 text-sm font-medium text-sky-200 hover:bg-sky-400/20"><FileSpreadsheet size={17} />Sample Format<Download size={14} /></button>
        <div className="relative w-full md:w-80"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search return, customer, product..." className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2.5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-emerald-500/50" /></div>
        <button type="button" onClick={() => void loadRows()} className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Refresh sales returns"><RefreshCw size={17} className={loading ? "animate-spin" : ""} /></button>
      </div>
    </div>
    {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>}
    {pendingImport && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setPendingImport(null)}><div className="w-full max-w-lg rounded-2xl border border-amber-400/25 bg-[#101c18] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}><div className="flex items-start justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-amber-300">Duplicate returns found</p><h2 className="mt-2 text-xl font-semibold text-white">Replace matching sales returns?</h2></div><button type="button" onClick={() => setPendingImport(null)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close confirmation"><X size={18} /></button></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-500">New rows</p><p className="mt-2 text-2xl font-semibold text-emerald-300">{pendingImport.rows.length.toLocaleString()}</p></div><div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Rows to replace</p><p className="mt-2 text-2xl font-semibold text-amber-300">{pendingImport.replacingCount.toLocaleString()}</p></div></div><p className="mt-4 text-sm leading-6 text-slate-300">New return invoices will be appended. Existing matching return invoices will be replaced only after confirmation.</p><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => setPendingImport(null)} className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10">Cancel</button><button type="button" onClick={() => { const next = pendingImport; setUploading(true); void commitImport(next.rows, next.duplicateNumbers).catch((commitError) => setError(commitError instanceof Error ? commitError.message : "Unable to replace sales returns.")).finally(() => setUploading(false)); }} className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-[#17120a] hover:bg-amber-300">Replace and import</button></div></div></div>}
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4"><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Return invoices</p><p className="mt-2 text-2xl font-semibold">{overview.invoices.toLocaleString()}</p></div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Customers</p><p className="mt-2 text-2xl font-semibold text-sky-300">{overview.customers.toLocaleString()}</p></div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Returned quantity</p><p className="mt-2 text-2xl font-semibold">{overview.quantity.toLocaleString()}</p></div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Gross returns</p><p className="mt-2 text-2xl font-semibold text-amber-300">{money(overview.gross)}</p></div></div>
    <div className="overflow-x-auto rounded-2xl border border-white/[0.08] bg-white/[0.025]"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Return Invoice</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Product</th><th className="px-4 py-3">Product Code</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Gross</th><th className="px-4 py-3">Branch</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{visibleRows.map((row, index) => <tr key={row["SALES INVOICE"] + "-" + row["PRODUCT CODE"] + "-" + index} className="hover:bg-white/[0.03]"><td className="whitespace-nowrap px-4 py-3 text-slate-400">{row.DATE}</td><td className="px-4 py-3 font-semibold text-amber-300">{row["SALES INVOICE"]}</td><td className="max-w-[280px] truncate px-4 py-3 text-slate-200" title={row["Customer name"]}>{row["Customer name"]}</td><td className="max-w-[300px] truncate px-4 py-3 text-slate-300" title={row.PRODUCT}>{row.PRODUCT}</td><td className="px-4 py-3 text-slate-400">{row["PRODUCT CODE"]}</td><td className="px-4 py-3 text-right tabular-nums text-slate-300">{row.QTY.toLocaleString()}</td><td className="px-4 py-3 text-right font-semibold tabular-nums text-amber-300">{money(row.GROSS)}</td><td className="px-4 py-3 text-slate-400">{row.BRANCH}</td></tr>)}{!visibleRows.length && <tr><td colSpan={8} className="px-4 py-12 text-center text-slate-500">{loading ? "Loading sales returns..." : "No sales return records found."}</td></tr>}</tbody></table></div>
  </div>;
}
