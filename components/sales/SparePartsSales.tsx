"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Download, FileSpreadsheet, RefreshCw, Search, Upload, X, Filter } from "lucide-react";
import * as XLSX from "xlsx";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type SparePartRow = {
  DATE: string;
  "SALES INVOICE": string;
  "INVOICE TYPE": string;
  "PROFORMA INVOICE"?: string;
  "CUSTOMER CODE": string;
  CUSTOMER: string;
  "PRODUCT CODE": string;
  "PRODUCT TYPE"?: string;
  PRODUCT: string;
  "CLASSIFICATION TYPE": string;
  RATE?: number;
  GROSS?: number;
  "TOTAL DISCOUNT"?: number;
  QTY: number;
  "NET AMOUNT": number;
  "ADV AMOUNT"?: number;
  BRANCH: string;
  "SALES PERSON"?: string;
  MANUFACTURE?: string;
  "SALES ACCOUNT": string;
  HELPER?: string;
};

type SparePartInvoice = {
  date: string;
  invoice: string;
  branch: string;
  customer: string;
  qty: number;
  netAmount: number;
};

type PendingImport = {
  rows: SparePartRow[];
  duplicateInvoiceNumbers: string[];
  replacingCount: number;
};

const DATABASE_PAGE_SIZE = 1000;
const UPLOAD_BATCH_SIZE = 500;

const textValue = (value: unknown) => value === null || value === undefined ? "" : String(value).trim();
const numberValue = (value: unknown) => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
const dateValue = (value: unknown) => {
  const formatCalendarDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  if (value instanceof Date) return formatCalendarDate(value);
  if (typeof value === "number") {
    const date = XLSX.SSF.parse_date_code(value);
    if (date) return `${date.y}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
  }
  if (!value) return "";
  const raw = String(value).trim();
  const isoDate = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoDate) return `${isoDate[1]}-${String(Number(isoDate[2])).padStart(2, "0")}-${String(Number(isoDate[3])).padStart(2, "0")}`;
  const parsed = new Date(raw);
  return !Number.isNaN(parsed.getTime()) ? formatCalendarDate(parsed) : "";
};

const parseSpareRows = (rawRows: Record<string, unknown>[]): SparePartRow[] => rawRows
  .filter((row) => textValue(row["SALES INVOICE"] ?? row["Sales Invoice"]))
  .map((row) => ({
    DATE: dateValue(row.DATE ?? row.Date ?? row.date),
    "SALES INVOICE": textValue(row["SALES INVOICE"] ?? row["Sales Invoice"]),
    "INVOICE TYPE": textValue(row["INVOICE TYPE"] ?? row["Invoice Type"]) || "Spare Parts",
    "PROFORMA INVOICE": textValue(row["PROFORMA INVOICE"] ?? row["Proforma Invoice"]),
    "CUSTOMER CODE": textValue(row["CUSTOMER CODE"] ?? row["Customer Code"]),
    CUSTOMER: textValue(row.CUSTOMER ?? row["Customer name"] ?? row.Customer),
    "PRODUCT CODE": textValue(row["PRODUCT CODE"] ?? row["Product Code"]),
    "PRODUCT TYPE": textValue(row["PRODUCT TYPE"] ?? row["Product Type"]),
    PRODUCT: textValue(row.PRODUCT ?? row.Product),
    "CLASSIFICATION TYPE": textValue(row["CLASSIFICATION TYPE"] ?? row["Classification Type"] ?? row["PRODUCT CLASSIFICATION"] ?? row["Product Classification"]),
    RATE: numberValue(row.RATE ?? row.Rate),
    GROSS: numberValue(row.GROSS ?? row.Gross),
    "TOTAL DISCOUNT": numberValue(row["TOTAL DISCOUNT"] ?? row["Total Discount"]),
    QTY: numberValue(row.QTY ?? row["Qty."] ?? row.Qty),
    "NET AMOUNT": numberValue(row["NET AMOUNT"] ?? row["Net Amount"]),
    "ADV AMOUNT": numberValue(row["ADV AMOUNT"] ?? row["Adv Amount"]),
    BRANCH: textValue(row.BRANCH ?? row.Branch),
    "SALES PERSON": textValue(row["SALES PERSON"] ?? row["Sales Person"]),
    MANUFACTURE: textValue(row.MANUFACTURE ?? row.Manufacture),
    "SALES ACCOUNT": textValue(row["SALES ACCOUNT"] ?? row["Sales Account"] ?? row["Sales Acc"]) || "Spare Parts Sales",
    HELPER: textValue(row.HELPER ?? row.Helper),
  }));

const formatDate = (date: string) => date ? new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase() : "-";
const formatAmount = (value: number) => `SAR ${new Intl.NumberFormat("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0)}`;

export default function SparePartsSales({ yearFilter = "all", monthFilter = "all" }: { yearFilter?: string; monthFilter?: string }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [rows, setRows] = useState<SparePartRow[]>([]);
  const [search, setSearch] = useState("");
  const [customerFilters, setCustomerFilters] = useState<string[]>([]);
  const [productFilters, setProductFilters] = useState<string[]>([]);
  const [branchFilters, setBranchFilters] = useState<string[]>([]);
  const [salesAccountFilters, setSalesAccountFilters] = useState<string[]>([]);
  const [classificationTypeFilters, setClassificationTypeFilters] = useState<string[]>([]);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<SparePartInvoice | null>(null);

  const deferredSearch = useDeferredValue(search);
  const deferredCustomerFilters = useDeferredValue(customerFilters);
  const deferredProductFilters = useDeferredValue(productFilters);
  const deferredBranchFilters = useDeferredValue(branchFilters);
  const deferredSalesAccountFilters = useDeferredValue(salesAccountFilters);

  const loadRows = async () => {
    setLoading(true);
    setError("");
    const { count, error: countError } = await supabase
      .from("sales_invoice_rows")
      .select("id", { count: "exact", head: true })
      .contains("row_data", { "INVOICE TYPE": "Spare Parts" });
    if (countError) {
      setError(countError.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const offsets = Array.from({ length: Math.ceil((count ?? 0) / DATABASE_PAGE_SIZE) }, (_, index) => index * DATABASE_PAGE_SIZE);
    const results = await Promise.all(offsets.map((offset) => supabase
      .from("sales_invoice_rows")
      .select("row_data")
      .contains("row_data", { "INVOICE TYPE": "Spare Parts" })
      .order("created_at", { ascending: true })
      .range(offset, offset + DATABASE_PAGE_SIZE - 1)));
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      setError(failed.error.message);
      setRows([]);
      setLoading(false);
      return;
    }
    const loaded = results.flatMap((result) => (result.data ?? []).map((record) => {
      const raw = record.row_data as Record<string, unknown>;
      return { ...raw, "SALES ACCOUNT": textValue(raw["SALES ACCOUNT"] ?? raw["Sales Account"]), "CLASSIFICATION TYPE": textValue(raw["CLASSIFICATION TYPE"] ?? raw["Classification Type"]), } as SparePartRow;
    }));

    const spareRows = loaded.filter((row) => row && row["SALES INVOICE"] && row["INVOICE TYPE"] === "Spare Parts");
    const productCodes = [
      ...new Set(
        spareRows
          .map((row) => textValue(row["PRODUCT CODE"]).toUpperCase())
          .filter(Boolean)
      ),
    ];
    const productClassificationTypes = new Map<string, string>();

    // Classification Type is maintained in Products. Enrich imported spare
    // sales rows by product code so the filter remains complete and accurate.
    for (let index = 0; index < productCodes.length; index += 500) {
      const { data: productRows, error: productError } = await supabase
        .from("products")
        .select("product_code, classification_type")
        .in("product_code", productCodes.slice(index, index + 500));
      if (productError) {
        setError(`Unable to connect spare-part products: ${productError.message}`);
        setRows([]);
        setLoading(false);
        return;
      }
      (productRows ?? []).forEach((product) => {
        const classificationType = textValue(product.classification_type);
        if (classificationType) {
          productClassificationTypes.set(
            textValue(product.product_code).toUpperCase(),
            classificationType
          );
        }
      });
    }

    setRows(spareRows.map((row) => ({
      ...row,
      "CLASSIFICATION TYPE": row["CLASSIFICATION TYPE"] || productClassificationTypes.get(textValue(row["PRODUCT CODE"]).toUpperCase()) || "",
    })));
    setLoading(false);
  };

  useEffect(() => { void loadRows(); }, []);

  const invoices = useMemo(() => {
    const grouped = new Map<string, SparePartInvoice>();
    rows.forEach((row) => {
      const current = grouped.get(row["SALES INVOICE"]);
      if (current) {
        current.qty += row.QTY;
        current.netAmount += row["NET AMOUNT"];
      } else {
        grouped.set(row["SALES INVOICE"], { date: row.DATE, invoice: row["SALES INVOICE"], branch: row.BRANCH, customer: row.CUSTOMER, qty: row.QTY, netAmount: row["NET AMOUNT"] });
      }
    });
    return [...grouped.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [rows]);

  const filtered = useMemo(() => {
    const query = deferredSearch.toLowerCase().trim();
    const matchingInvoiceNumbers = new Set(rows.filter((row) =>
      (!deferredCustomerFilters.length || deferredCustomerFilters.includes(row.CUSTOMER)) &&
      (!deferredProductFilters.length || deferredProductFilters.includes(row.PRODUCT)) &&
      (!deferredBranchFilters.length || deferredBranchFilters.includes(row.BRANCH)) &&
      (!classificationTypeFilters.length || classificationTypeFilters.includes(row["CLASSIFICATION TYPE"])) &&
      (!deferredSalesAccountFilters.length || deferredSalesAccountFilters.includes(row["SALES ACCOUNT"]))
    ).map((row) => row["SALES INVOICE"]));
    return invoices.filter((invoice) => matchingInvoiceNumbers.has(invoice.invoice) &&
      (yearFilter === "all" || invoice.date.slice(0, 4) === yearFilter) &&
      (monthFilter === "all" || invoice.date.slice(5, 7) === monthFilter) &&
      (!fromDate || invoice.date >= fromDate) &&
      (!toDate || invoice.date <= toDate) &&
      (!query || [invoice.invoice, invoice.branch, invoice.customer].join(" ").toLowerCase().includes(query)));
  }, [invoices, rows, deferredSearch, deferredCustomerFilters, deferredProductFilters, deferredBranchFilters, deferredSalesAccountFilters, classificationTypeFilters, yearFilter, monthFilter, fromDate, toDate]);

  const overview = useMemo(() => ({
    totalInvoices: filtered.length,
    totalCustomers: new Set(filtered.map((invoice) => invoice.customer).filter(Boolean)).size,
    totalNetAmount: filtered.reduce((sum, invoice) => sum + invoice.netAmount, 0),
  }), [filtered]);

  const filterOptions = useMemo(() => ({
    customer: [...new Set(rows.map((row) => row.CUSTOMER).filter(Boolean))].sort(),
    product: [...new Set(rows.map((row) => row.PRODUCT).filter(Boolean))].sort(),
    branch: [...new Set(rows.map((row) => row.BRANCH).filter(Boolean))].sort(),
    classificationType: [...new Set(rows.map((row) => row["CLASSIFICATION TYPE"]).filter(Boolean))].sort(),
    salesAccount: [...new Set(rows.map((row) => row["SALES ACCOUNT"]).filter(Boolean))].sort(),
  }), [rows]);

  const downloadSampleExcel = () => {
    const sampleHeaders = [
      "Date", "SALES INVOICE", "Invoice Type", "PROFORMA INVOICE", "Customer Code", "Customer name",
      "Product Code", "PRODUCT TYPE", "Product", "Qty.", "Rate", "Gross", "Total Discount", "Net Amount",
      "ADV AMOUNT", "Branch", "SALES PERSON", "MANUFACTURE", "PRODUCT CLASSIFICATION", "Helper",
    ];
    const sampleRows = [sampleHeaders, new Array(sampleHeaders.length).fill("")];
    const instructions = [
      { FIELD: "Date", DETAILS: "Required; invoice date in YYYY-MM-DD format" },
      { FIELD: "SALES INVOICE", DETAILS: "Required; one row per spare-part invoice item" },
      { FIELD: "Invoice Type", DETAILS: "Use Spare Parts. Product invoices belong in the Product Sales Invoice section." },
      { FIELD: "Customer Code", DETAILS: "Customer code from the customer catalogue" },
      { FIELD: "Customer name", DETAILS: "Customer name" },
      { FIELD: "Product Code", DETAILS: "Spare-part product code" },
      { FIELD: "PRODUCT TYPE", DETAILS: "Spare-part product type" },
      { FIELD: "Product", DETAILS: "Spare-part product name" },
      { FIELD: "Qty.", DETAILS: "Quantity sold" },
      { FIELD: "Rate / Gross / Total Discount", DETAILS: "Optional pricing fields; Net Amount is the imported line total" },
      { FIELD: "Net Amount", DETAILS: "Net line amount after discount" },
      { FIELD: "PRODUCT CLASSIFICATION", DETAILS: "Optional classification; the report also enriches this from the product catalogue by Product Code" },
      { FIELD: "Branch", DETAILS: "Sales branch" },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(sampleRows), "Spare Parts Sales");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(instructions), "Instructions");
    XLSX.writeFile(workbook, "FactoryOS-Spare-Parts-Sales-Sample.xlsx");
  };

  const commitImport = async (imported: SparePartRow[], duplicateInvoiceNumbers: string[]) => {
    if (duplicateInvoiceNumbers.length) {
      const { error: deleteError } = await supabase
        .from("sales_invoice_rows")
        .delete()
        .in("invoice_number", duplicateInvoiceNumbers)
        .contains("row_data", { "INVOICE TYPE": "Spare Parts" });
      if (deleteError) throw deleteError;
    }

    try {
      for (let index = 0; index < imported.length; index += UPLOAD_BATCH_SIZE) {
        const batch = imported.slice(index, index + UPLOAD_BATCH_SIZE);
        setProgress(`Uploading ${Math.min(index + batch.length, imported.length).toLocaleString()} of ${imported.length.toLocaleString()} rows...`);
        const { error: insertError } = await supabase.from("sales_invoice_rows").insert(batch.map((row) => ({ invoice_number: row["SALES INVOICE"], row_data: row })));
        if (insertError) throw insertError;
      }
      const { error: summaryError } = await supabase.rpc("refresh_product_sales_summary");
      if (summaryError) throw summaryError;
      await loadRows();
      setProgress("");
      setPendingImport(null);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to import spare parts sales data.");
      setProgress("");
    }
  };

  const uploadFile = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!worksheet) throw new Error("The selected workbook has no readable worksheet.");
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: "" });
      const invalidInvoiceType = raw.find((row) => {
        const invoiceType = textValue(row["INVOICE TYPE"] ?? row["Invoice Type"]);
        return invoiceType && invoiceType.toLowerCase() !== "spare parts";
      });
      if (invalidInvoiceType) throw new Error("This importer accepts only rows with INVOICE TYPE = Spare Parts.");
      const imported = parseSpareRows(raw);
      if (!imported.length) throw new Error("No spare parts invoice rows found.");

      const invoiceNumbers = [...new Set(imported.map((row) => row["SALES INVOICE"]).filter(Boolean))];
      const existingRows: { invoice_number: string | null }[] = [];
      for (let index = 0; index < invoiceNumbers.length; index += DATABASE_PAGE_SIZE) {
        const invoiceBatch = invoiceNumbers.slice(index, index + DATABASE_PAGE_SIZE);
        const { data, error: existingError } = await supabase
          .from("sales_invoice_rows")
          .select("invoice_number, row_data")
          .in("invoice_number", invoiceBatch)
          .contains("row_data", { "INVOICE TYPE": "Spare Parts" });
        if (existingError) throw existingError;
        existingRows.push(...((data ?? []) as { invoice_number: string | null }[]));
      }

      const duplicateInvoiceNumbers = [...new Set(existingRows.map((row) => row.invoice_number).filter((value): value is string => Boolean(value)))];
      const replacingCount = existingRows.length;
      if (duplicateInvoiceNumbers.length) {
        setPendingImport({ rows: imported, duplicateInvoiceNumbers, replacingCount });
      } else {
        await commitImport(imported, []);
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Unable to import spare parts sales data.");
      setProgress("");
    } finally {
      setUploading(false);
    }
  };

  return <div className="w-full min-w-0 space-y-5 text-white">
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
      <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Spare Parts Sales</h1>
      <div className="flex flex-wrap items-center gap-3">
        <label className={`flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-medium text-[#07130d] transition hover:bg-emerald-300 ${uploading ? "pointer-events-none opacity-60" : ""}`}>
          <Upload size={17} />{uploading ? progress || "Uploading..." : "Import Excel"}
          <input type="file" accept=".xlsx,.xls" className="hidden" disabled={uploading} onChange={(event) => { void uploadFile(event.target.files?.[0]); event.currentTarget.value = ""; }} />
        </label>
        <button type="button" onClick={downloadSampleExcel} className="flex items-center gap-2 rounded-xl border border-sky-400/25 bg-sky-400/10 px-4 py-2.5 text-sm font-medium text-sky-200 transition hover:border-sky-300/40 hover:bg-sky-400/20" title="Download the Spare Parts Sales import format">
          <FileSpreadsheet size={17} />Sample Format<Download size={14} />
        </button>
        <div className="relative w-full md:w-80"><Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search invoice, customer, branch..." className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2.5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-emerald-500/50" /></div>
        <button onClick={() => setAdvancedFiltersOpen(true)} aria-label="Open filters" title="Filters" className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-400/10 text-sky-300 transition hover:bg-sky-400/20"><Filter size={17} /></button>
        <button onClick={() => void loadRows()} aria-label="Refresh spare parts sales" title="Refresh" className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-400 hover:bg-white/10 hover:text-white"><RefreshCw size={17} className={loading ? "animate-spin" : ""} /></button>
      </div>
    </div>
    {error && <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</div>}
    {pendingImport && <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setPendingImport(null)}><div className="w-full max-w-lg rounded-2xl border border-amber-400/25 bg-[#101c18] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}><div className="flex items-start justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-amber-300">Duplicate invoices found</p><h2 className="mt-2 text-xl font-semibold text-white">Replace matching spare parts sales?</h2></div><button type="button" onClick={() => setPendingImport(null)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close confirmation"><X size={18} /></button></div><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-500">New rows</p><p className="mt-2 text-2xl font-semibold text-emerald-300">{pendingImport.rows.length.toLocaleString()}</p></div><div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Rows to replace</p><p className="mt-2 text-2xl font-semibold text-amber-300">{pendingImport.replacingCount.toLocaleString()}</p></div></div><p className="mt-4 text-sm leading-6 text-slate-300">Existing records will stay untouched except for the {pendingImport.duplicateInvoiceNumbers.length.toLocaleString()} matching invoice{pendingImport.duplicateInvoiceNumbers.length === 1 ? "" : "s"}. New invoices will be appended.</p><div className="mt-6 flex justify-end gap-3"><button type="button" onClick={() => setPendingImport(null)} className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10">Cancel</button><button type="button" onClick={() => { const next = pendingImport; setUploading(true); setProgress("Replacing matching invoices..."); void commitImport(next.rows, next.duplicateInvoiceNumbers).catch((err) => setError(err instanceof Error ? err.message : "Unable to replace matching invoices.")).finally(() => setUploading(false)); }} className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-[#17120a] hover:bg-amber-300">Replace and import</button></div></div></div>}
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Total invoices</p><p className="mt-2 text-2xl font-semibold text-white">{overview.totalInvoices.toLocaleString()}</p></div>
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Total customers</p><p className="mt-2 text-2xl font-semibold text-sky-300">{overview.totalCustomers.toLocaleString()}</p></div>
      <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Total net amount</p><p className="mt-2 text-2xl font-semibold text-emerald-300">{formatAmount(overview.totalNetAmount)}</p></div>
    </div>
    <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <SearchableFilter options={filterOptions.customer} value={customerFilters} placeholder="Customer" onChange={setCustomerFilters} />
      <SearchableFilter options={filterOptions.product} value={productFilters} placeholder="Product" onChange={setProductFilters} />
      <SearchableFilter options={filterOptions.branch} value={branchFilters} placeholder="Branch" onChange={setBranchFilters} />
      <SearchableFilter options={filterOptions.salesAccount} value={salesAccountFilters} placeholder="Sales Account" onChange={setSalesAccountFilters} />
    </div>
    {advancedFiltersOpen && <div className="fixed inset-0 z-[80] flex justify-end bg-black/70 backdrop-blur-sm" onClick={() => setAdvancedFiltersOpen(false)}><aside className="flex h-full w-full max-w-md flex-col border-l border-sky-400/20 bg-[#0b1712] shadow-2xl" onClick={(event) => event.stopPropagation()}><div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div><h2 className="mt-1 text-lg font-semibold text-white">Filter Spare Parts Sales</h2></div><button onClick={() => setAdvancedFiltersOpen(false)} aria-label="Close filters" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button></div><div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5"><div className="grid grid-cols-2 gap-3"><label className="block"><span className="mb-1.5 block text-xs text-slate-500">From date</span><input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-sky-400/50" /></label><label className="block"><span className="mb-1.5 block text-xs text-slate-500">To date</span><input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="w-full rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-sky-400/50" /></label></div><SearchableFilter options={filterOptions.customer} value={customerFilters} placeholder="Customer" onChange={setCustomerFilters} /><SearchableFilter options={filterOptions.classificationType} value={classificationTypeFilters} placeholder="Classification Type" onChange={setClassificationTypeFilters} /><SearchableFilter options={filterOptions.product} value={productFilters} placeholder="Product" onChange={setProductFilters} /><SearchableFilter options={filterOptions.branch} value={branchFilters} placeholder="Branch" onChange={setBranchFilters} /></div><div className="flex gap-2 border-t border-white/10 p-5"><button onClick={() => { setCustomerFilters([]); setClassificationTypeFilters([]); setProductFilters([]); setBranchFilters([]); setFromDate(""); setToDate(""); }} className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10">Reset filters</button><button onClick={() => setAdvancedFiltersOpen(false)} className="flex-1 rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-medium text-[#07130d] hover:bg-sky-300">Apply filters</button></div></aside></div>}
    <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]"><div className="overflow-x-auto"><table className="w-full min-w-[900px] table-fixed text-left text-sm"><thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-slate-500"><tr><th className="w-[14%] px-5 py-4">Date</th><th className="w-[20%] px-5 py-4">Sales Invoice</th><th className="w-[18%] px-5 py-4">Branch</th><th className="w-[30%] px-5 py-4">Customer</th><th className="w-[9%] px-5 py-4 text-right">Qty</th><th className="w-[17%] px-5 py-4 text-right">Net Amount</th></tr></thead><tbody className="divide-y divide-white/[0.05]">{loading ? <tr><td colSpan={6} className="px-5 py-16 text-center text-slate-500">Loading...</td></tr> : filtered.map((invoice) => <tr key={invoice.invoice} onClick={() => setSelectedInvoice(invoice)} className="cursor-pointer hover:bg-emerald-500/[0.04]"><td className="whitespace-nowrap px-5 py-4 text-slate-400">{formatDate(invoice.date)}</td><td className="truncate px-5 py-4 font-semibold text-emerald-300" title={invoice.invoice}>{invoice.invoice}</td><td className="truncate px-5 py-4 text-slate-400" title={invoice.branch}>{invoice.branch || "-"}</td><td className="truncate px-5 py-4 text-slate-300" title={invoice.customer}>{invoice.customer || "-"}</td><td className="px-5 py-4 text-right tabular-nums text-slate-300">{invoice.qty}</td><td className="whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums text-white">{formatAmount(invoice.netAmount)}</td></tr>)}{!loading && !filtered.length && <tr><td colSpan={6} className="px-5 py-16 text-center text-slate-500">No spare parts sales found.</td></tr>}</tbody></table></div></div>
    {selectedInvoice && <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm" onClick={() => setSelectedInvoice(null)}><aside className="flex h-full w-full md:w-[90vw] md:max-w-[90vw] flex-col border-l border-white/10 bg-[#0b1511] shadow-2xl" onClick={(event) => event.stopPropagation()}><div className="flex items-center justify-between border-b border-white/10 p-6"><div><p className="text-xs uppercase tracking-widest text-emerald-400">Invoice details</p><h2 className="mt-2 text-xl font-semibold text-white">{selectedInvoice.invoice}</h2></div><button onClick={() => setSelectedInvoice(null)} aria-label="Close preview" className="rounded-lg border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={19} /></button></div><div className="flex-1 space-y-6 overflow-y-auto p-6"><div className="grid grid-cols-2 gap-4 md:grid-cols-3"><div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Invoice date</p><p className="mt-2 break-words text-sm font-medium text-slate-200">{formatDate(selectedInvoice.date)}</p></div><div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Branch</p><p className="mt-2 break-words text-sm font-medium text-slate-200">{selectedInvoice.branch || "-"}</p></div><div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Sales account</p><p className="mt-2 break-words text-sm font-medium text-slate-200">{rows.find((row) => row["SALES INVOICE"] === selectedInvoice.invoice)?.["SALES ACCOUNT"] || "-"}</p></div><div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Customer</p><p className="mt-2 break-words text-sm font-semibold text-white">{selectedInvoice.customer || "-"}</p><p className="mt-2 text-xs text-slate-500">Code: {rows.find((row) => row["SALES INVOICE"] === selectedInvoice.invoice)?.["CUSTOMER CODE"] || "-"}</p></div><div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Total quantity</p><p className="mt-2 break-words text-sm font-medium text-slate-200">{selectedInvoice.qty}</p></div><div className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Net amount</p><p className="mt-2 break-words text-sm font-medium text-slate-200">{formatAmount(selectedInvoice.netAmount)}</p></div></div><div className="overflow-x-auto rounded-xl border border-white/[0.08]"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-white/[0.04] text-xs text-slate-500"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Code</th><th className="px-4 py-3">Class type</th><th className="px-4 py-3">Sales account</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Net amount</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{rows.filter((row) => row["SALES INVOICE"] === selectedInvoice.invoice).map((row, index) => <tr key={`${row["PRODUCT CODE"]}-${index}`}><td className="px-4 py-3"><p className="font-medium text-slate-200">{row.PRODUCT || "-"}</p></td><td className="px-4 py-3 text-xs text-slate-400">{row["PRODUCT CODE"] || "-"}</td><td className="px-4 py-3"><span className="inline-flex rounded-lg border border-emerald-500/20 bg-emerald-500/[0.08] px-2.5 py-1 text-xs text-emerald-300">{row["CLASSIFICATION TYPE"] || "-"}</span></td><td className="px-4 py-3 text-slate-400">{row["SALES ACCOUNT"] || "-"}</td><td className="px-4 py-3 text-right tabular-nums">{row.QTY}</td><td className="px-4 py-3 text-right font-medium tabular-nums"><span className="text-slate-200">{formatAmount(row["NET AMOUNT"])}</span></td></tr>)}</tbody></table></div><div className="ml-auto max-w-sm space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-5"><div className="flex justify-between gap-4 text-sm"><span className="text-slate-400">Total quantity</span><span className="font-medium tabular-nums text-slate-200">{selectedInvoice.qty}</span></div><div className="flex justify-between gap-4 text-sm"><span className="text-slate-400">Net amount</span><span className="font-medium tabular-nums text-slate-200">{formatAmount(selectedInvoice.netAmount)}</span></div></div></div></aside></div>}
  </div>;
}

function SearchableFilter({ options, value, placeholder, onChange }: { options: string[]; value: string[]; placeholder: string; onChange: (value: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, []);

  const matches = options.filter((option) => option.toLowerCase().includes(deferredQuery.toLowerCase())).slice(0, 100);
  return <div ref={containerRef} className="relative w-full min-w-0">
    <div className="flex items-center rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5">
      <Search size={15} className="mr-2 shrink-0 text-slate-500" />
      <input value={open ? query : value.length === 1 ? value[0] : value.length > 1 ? `${value.length} selected` : ""} onFocus={() => { setOpen(true); setQuery(""); }} onChange={(event) => { setOpen(true); setQuery(event.target.value); }} placeholder={`All ${placeholder}`} className="min-w-0 flex-1 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-500" />
      {value.length > 0 && <button onClick={() => { onChange([]); setQuery(""); }} className="ml-2 text-slate-500 hover:text-white" aria-label={`Clear ${placeholder}`}><X size={14} /></button>}
    </div>
    {open && <div className="absolute left-0 top-full z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#102019] p-1 shadow-2xl">
      {matches.length ? matches.map((option) => <button key={option} onMouseDown={(event) => event.preventDefault()} onClick={() => onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option])} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-emerald-400/10 hover:text-white"><span className={`flex h-4 w-4 items-center justify-center rounded border ${value.includes(option) ? "border-emerald-400 bg-emerald-400 text-[#07130d]" : "border-white/20"}`}>{value.includes(option) ? "✓" : ""}</span>{option}</button>) : <p className="px-3 py-3 text-sm text-slate-500">No matches found</p>}
      {matches.length === 100 && <p className="px-3 py-2 text-xs text-slate-600">Type to narrow the results</p>}
    </div>}
  </div>;
}
