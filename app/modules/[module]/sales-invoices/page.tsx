

"use client";

import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  Search,
  Upload,
  Download,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  RefreshCw,
  FileText,
  Building2,
  Users,
  Package,
  Wallet,
} from "lucide-react";

type SalesRow = {
  DATE: string;
  "SALES INVOICE": string;
  "PROFORMA INVOICE": string;
  "CUSTOMER CODE": string;
  CUSTOMER: string;
  "PRODUCT CODE": string;
  "PRODUCT TYPE": string;
  PRODUCT: string;
  QTY: number;
  Rate: number;
  Gross: number;
  "Total Discount": number;
  "NET AMOUNT": number;
  "ADV AMOUNT": number;
  BRANCH: string;
  SALESPERSON: string;
  MANUFACTURER: string;
  "PRODUCT CLASSIFICATION": string;
  Helper: string;
};

type Invoice = {
  number: string;
  date: string;
  customer: string;
  customerCode: string;
  proforma: string;
  branch: string;
  salesperson: string;
  manufacturer: string;
  classification: string;
  quantity: number;
  gross: number;
  discount: number;
  net: number;
  advance: number;
  products: SalesRow[];
};

const PAGE_SIZE = 10;

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value || 0);

const dateValue = (value: unknown): string => {
  if (value instanceof Date) return value.toISOString().slice(0, 10);

  if (typeof value === "number") {
    const date = XLSX.SSF.parse_date_code(value);
    if (date) {
      return `${date.y}-${String(date.m).padStart(2, "0")}-${String(
        date.d
      ).padStart(2, "0")}`;
    }
  }

  if (value) {
    const parsed = new Date(String(value));
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }

  return "";
};

const numberValue = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const textValue = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value).trim();

function parseRows(rawRows: Record<string, unknown>[]): SalesRow[] {
  return rawRows
    .filter((row) => textValue(row["SALES INVOICE"]))
    .map((row) => ({
      DATE: dateValue(row.DATE),
      "SALES INVOICE": textValue(row["SALES INVOICE"]),
      "PROFORMA INVOICE": textValue(row["PROFORMA INVOICE"]),
      "CUSTOMER CODE": textValue(row["CUSTOMER CODE"]),
      CUSTOMER: textValue(row.CUSTOMER),
      "PRODUCT CODE": textValue(row["PRODUCT CODE"]),
      "PRODUCT TYPE": textValue(row["PRODUCT TYPE"]),
      PRODUCT: textValue(row.PRODUCT),
      QTY: numberValue(row.QTY),
      Rate: numberValue(row.Rate),
      Gross: numberValue(row.Gross),
      "Total Discount": numberValue(row["Total Discount"]),
      "NET AMOUNT": numberValue(row["NET AMOUNT"]),
      "ADV AMOUNT": numberValue(row["ADV AMOUNT"]),
      BRANCH: textValue(row.BRANCH),
      SALESPERSON: textValue(row.SALESPERSON),
      MANUFACTURER: textValue(row.MANUFACTURER),
      "PRODUCT CLASSIFICATION": textValue(
        row["PRODUCT CLASSIFICATION"]
      ),
      Helper: textValue(row.Helper),
    }));
}

function groupInvoices(rows: SalesRow[]): Invoice[] {
  const groups = new Map<string, SalesRow[]>();

  rows.forEach((row) => {
    const key = row["SALES INVOICE"];
    const existing = groups.get(key) || [];
    existing.push(row);
    groups.set(key, existing);
  });

  return Array.from(groups.entries()).map(([number, products]) => {
    const first = products[0];

    return {
      number,
      date: first.DATE,
      customer: first.CUSTOMER,
      customerCode: first["CUSTOMER CODE"],
      proforma: first["PROFORMA INVOICE"],
      branch: first.BRANCH,
      salesperson: first.SALESPERSON,
      manufacturer: first.MANUFACTURER,
      classification: first["PRODUCT CLASSIFICATION"],
      quantity: products.reduce((sum, row) => sum + row.QTY, 0),
      gross: products.reduce((sum, row) => sum + row.Gross, 0),
      discount: products.reduce(
        (sum, row) => sum + row["Total Discount"],
        0
      ),
      net: products.reduce((sum, row) => sum + row["NET AMOUNT"], 0),
      advance: products.reduce(
        (sum, row) => sum + row["ADV AMOUNT"],
        0
      ),
      products,
    };
  });
}

export default function SalesInvoicesPage() {
  const [rows, setRows] = useState<SalesRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("all");
  const [manufacturer, setManufacturer] = useState("all");
  const [classification, setClassification] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [selectedInvoice, setSelectedInvoice] =
    useState<Invoice | null>(null);
  const [error, setError] = useState("");

  const invoices = useMemo(() => groupInvoices(rows), [rows]);

  const branches = useMemo(
    () => [...new Set(rows.map((row) => row.BRANCH).filter(Boolean))].sort(),
    [rows]
  );

  const manufacturers = useMemo(
    () =>
      [...new Set(rows.map((row) => row.MANUFACTURER).filter(Boolean))].sort(),
    [rows]
  );

  const classifications = useMemo(
    () =>
      [
        ...new Set(
          rows.map((row) => row["PRODUCT CLASSIFICATION"]).filter(Boolean)
        ),
      ].sort(),
    [rows]
  );

  const filteredInvoices = useMemo(() => {
    const query = search.toLowerCase().trim();

    return invoices.filter((invoice) => {
      const matchesSearch =
        !query ||
        [
          invoice.number,
          invoice.customer,
          invoice.customerCode,
          invoice.proforma,
          invoice.branch,
          invoice.salesperson,
          ...invoice.products.map((product) => product.PRODUCT),
          ...invoice.products.map((product) => product["PRODUCT CODE"]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);

      const matchesBranch =
        branch === "all" || invoice.branch === branch;

      const matchesManufacturer =
        manufacturer === "all" ||
        invoice.products.some(
          (product) => product.MANUFACTURER === manufacturer
        );

      const matchesClassification =
        classification === "all" ||
        invoice.products.some(
          (product) =>
            product["PRODUCT CLASSIFICATION"] === classification
        );

      const matchesFrom = !fromDate || invoice.date >= fromDate;
      const matchesTo = !toDate || invoice.date <= toDate;

      return (
        matchesSearch &&
        matchesBranch &&
        matchesManufacturer &&
        matchesClassification &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [
    invoices,
    search,
    branch,
    manufacturer,
    classification,
    fromDate,
    toDate,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredInvoices.length / PAGE_SIZE)
  );

  const paginatedInvoices = filteredInvoices.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const totals = useMemo(
    () => ({
      invoices: filteredInvoices.length,
      net: filteredInvoices.reduce((sum, item) => sum + item.net, 0),
      advance: filteredInvoices.reduce(
        (sum, item) => sum + item.advance,
        0
      ),
      quantity: filteredInvoices.reduce(
        (sum, item) => sum + item.quantity,
        0
      ),
    }),
    [filteredInvoices]
  );

  const handleImport = async (file?: File) => {
    if (!file) return;

    setError("");

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];

      if (!worksheet) {
        throw new Error("The selected workbook has no readable worksheet.");
      }

      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        worksheet,
        { defval: "" }
      );

      const importedRows = parseRows(raw);

      if (!importedRows.length) {
        throw new Error(
          "No sales invoice records found. Please check the Excel column headings."
        );
      }

      setRows(importedRows);
      setFileName(file.name);
      setPage(1);
      setSelectedInvoice(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to import this file."
      );
    }
  };

  const resetFilters = () => {
    setSearch("");
    setBranch("all");
    setManufacturer("all");
    setClassification("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const exportExcel = () => {
    const exportRows = filteredInvoices.flatMap(
      (invoice) => invoice.products
    );

    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    const workbook = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(workbook, worksheet, "Sales Invoices");

    XLSX.writeFile(workbook, "FactoryOS-Sales-Invoices.xlsx");
  };

  const formatDate = (date: string) => {
    if (!date) return "â€”";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  return (
    <div className="min-h-screen space-y-6 bg-transparent p-5 text-white md:p-8">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.22em] text-emerald-400">
            SALES / INVOICES
          </div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            Product Sales Invoice
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            View, search, filter and manage your sales invoice records.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20">
            <Upload size={17} />
            Import Excel
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(event) => {
                handleImport(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </label>

          <button
            onClick={exportExcel}
            disabled={!filteredInvoices.length}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-4 py-2.5 text-sm text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Download size={17} />
            Export Excel
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Import status */}
      {fileName && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-sm">
          <FileSpreadsheet className="text-emerald-400" size={19} />
          <span className="text-slate-300">
            Imported: <strong className="text-white">{fileName}</strong>
          </span>
          <span className="ml-auto text-xs text-emerald-400">
            {rows.length} product rows
          </span>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Total invoices",
            value: totals.invoices.toLocaleString("en-IN"),
            icon: FileText,
            color: "text-emerald-400",
          },
          {
            label: "Net amount",
            value: money(totals.net),
            icon: Wallet,
            color: "text-cyan-400",
          },
          {
            label: "Advance amount",
            value: money(totals.advance),
            icon: Building2,
            color: "text-amber-400",
          },
          {
            label: "Total quantity",
            value: money(totals.quantity),
            icon: Package,
            color: "text-violet-400",
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <div
              key={item.label}
              className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-5 shadow-lg shadow-black/10 backdrop-blur-xl"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-400">{item.label}</span>
                <Icon size={19} className={item.color} />
              </div>
              <div className="mt-4 text-2xl font-semibold tracking-tight">
                {item.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters and invoice table */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] shadow-xl shadow-black/10 backdrop-blur-xl">
        <div className="flex flex-col justify-between gap-3 border-b border-white/[0.07] p-5 md:flex-row md:items-center">
          <div>
            <h2 className="font-semibold">Invoice records</h2>
            <p className="mt-1 text-xs text-slate-500">
              {filteredInvoices.length} invoices found
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Users size={15} />
            Grouped by sales invoice
          </div>
        </div>

        {/* Filter controls */}
        <div className="grid grid-cols-1 gap-3 border-b border-white/[0.07] p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="relative sm:col-span-2 xl:col-span-2">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
            />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search invoice, customer, product..."
              className="w-full rounded-xl border border-white/10 bg-black/20 py-2.5 pl-10 pr-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-emerald-500/50"
            />
          </div>

          <select
            value={branch}
            onChange={(event) => {
              setBranch(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-emerald-500/50"
          >
            <option value="all">All branches</option>
            {branches.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>

          <select
            value={manufacturer}
            onChange={(event) => {
              setManufacturer(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-emerald-500/50"
          >
            <option value="all">All manufacturers</option>
            {manufacturers.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>

          <select
            value={classification}
            onChange={(event) => {
              setClassification(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-emerald-500/50"
          >
            <option value="all">All classifications</option>
            {classifications.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>

          <button
            onClick={resetFilters}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-slate-300 transition hover:bg-white/10"
          >
            <RefreshCw size={15} />
            Reset filters
          </button>

          <div className="flex flex-col gap-1">
            <label className="text-xs text-slate-500">From date</label>
            <input
              type="date"
              value={fromDate}
              onChange={(event) => {
                setFromDate(event.target.value);
                setPage(1);
              }}
              className="min-w-0 rounded-xl border border-white/10 bg-[#101c18] px-2 py-2 text-xs text-slate-300 outline-none"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs text-slate-500">To date</label>
            <input
              type="date"
              value={toDate}
              onChange={(event) => {
                setToDate(event.target.value);
                setPage(1);
              }}
              className="min-w-0 rounded-xl border border-white/10 bg-[#101c18] px-2 py-2 text-xs text-slate-300 outline-none"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4 font-medium">Date</th>
                <th className="px-5 py-4 font-medium">Sales invoice</th>
                <th className="px-5 py-4 font-medium">Customer</th>
                <th className="px-5 py-4 font-medium">Branch</th>
                <th className="px-5 py-4 font-medium">Salesperson</th>
                <th className="px-5 py-4 text-right font-medium">Qty</th>
                <th className="px-5 py-4 text-right font-medium">Net amount</th>
                <th className="px-5 py-4 text-center font-medium">Products</th>
                <th className="px-5 py-4 text-center font-medium">Action</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-white/[0.05]">
              {paginatedInvoices.map((invoice) => (
                <tr
                  key={invoice.number}
                  className="transition hover:bg-emerald-500/[0.035]"
                >
                  <td className="whitespace-nowrap px-5 py-4 text-slate-400">
                    {formatDate(invoice.date)}
                  </td>

                  <td className="px-5 py-4">
                    <span className="font-semibold text-emerald-300">
                      {invoice.number}
                    </span>
                    <div className="mt-1 text-xs text-slate-500">
                      Proforma: {invoice.proforma || "â€”"}
                    </div>
                  </td>

                  <td className="max-w-[240px] px-5 py-4">
                    <div className="truncate font-medium text-slate-200">
                      {invoice.customer || "â€”"}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Code: {invoice.customerCode || "â€”"}
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <span className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs text-slate-300">
                      {invoice.branch || "â€”"}
                    </span>
                  </td>

                  <td className="max-w-[190px] truncate px-5 py-4 text-slate-400">
                    {invoice.salesperson || "â€”"}
                  </td>

                  <td className="px-5 py-4 text-right tabular-nums text-slate-300">
                    {money(invoice.quantity)}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums text-white">
                    {money(invoice.net)}
                  </td>

                  <td className="px-5 py-4 text-center text-slate-400">
                    {invoice.products.length}
                  </td>

                  <td className="px-5 py-4 text-center">
                    <button
                      onClick={() => setSelectedInvoice(invoice)}
                      className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
                    >
                      <Eye size={14} />
                      View
                    </button>
                  </td>
                </tr>
              ))}

              {!paginatedInvoices.length && (
                <tr>
                  <td colSpan={9} className="px-5 py-16 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white/[0.04] text-slate-500">
                      <FileSpreadsheet size={23} />
                    </div>
                    <p className="font-medium text-slate-300">
                      No invoices found
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Import an Excel file or change your filters.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex flex-col justify-between gap-3 border-t border-white/[0.07] px-5 py-4 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-500">
            Showing{" "}
            {filteredInvoices.length
              ? (page - 1) * PAGE_SIZE + 1
              : 0}{" "}
            to {Math.min(page * PAGE_SIZE, filteredInvoices.length)} of{" "}
            {filteredInvoices.length} invoices
          </p>

          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((current) => current - 1)}
              className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10 disabled:opacity-30"
            >
              <ChevronLeft size={17} />
            </button>

            <span className="min-w-20 text-center text-xs text-slate-400">
              Page {page} of {totalPages}
            </span>

            <button
              disabled={page >= totalPages}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-white/10 p-2 text-slate-300 hover:bg-white/10 disabled:opacity-30"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>

      {/* Invoice details modal */}
      {selectedInvoice && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          onClick={() => setSelectedInvoice(null)}
        >
          <div
            className="flex h-full w-full max-w-3xl flex-col border-l border-white/10 bg-[#0b1511] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 p-6">
              <div>
                <p className="text-xs uppercase tracking-widest text-emerald-400">
                  Invoice details
                </p>
                <h2 className="mt-2 text-xl font-semibold">
                  {selectedInvoice.number}
                </h2>
              </div>

              <button
                onClick={() => setSelectedInvoice(null)}
                className="rounded-lg border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X size={19} />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                {[
                  ["Invoice date", formatDate(selectedInvoice.date)],
                  ["Proforma invoice", selectedInvoice.proforma || "â€”"],
                  ["Customer code", selectedInvoice.customerCode || "â€”"],
                  ["Branch", selectedInvoice.branch || "â€”"],
                  ["Manufacturer", selectedInvoice.manufacturer || "â€”"],
                  ["Salesperson", selectedInvoice.salesperson || "â€”"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4"
                  >
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="mt-2 break-words text-sm font-medium text-slate-200">
                      {value}
                    </p>
                  </div>
                ))}
              </div>

              <div>
                <p className="text-xs uppercase tracking-wider text-slate-500">
                  Customer
                </p>
                <h3 className="mt-2 text-lg font-semibold">
                  {selectedInvoice.customer}
                </h3>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead className="bg-white/[0.04] text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Rate</th>
                      <th className="px-4 py-3 text-right">Net amount</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/[0.06]">
                    {selectedInvoice.products.map((product, index) => (
                      <tr key={`${product.Helper}-${index}`}>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-200">
                            {product.PRODUCT}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            {product["PRODUCT TYPE"]}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-400">
                          {product["PRODUCT CODE"]}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {money(product.QTY)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {money(product.Rate)}
                        </td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {money(product["NET AMOUNT"])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="ml-auto max-w-sm space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-5">
                {[
                  ["Gross amount", selectedInvoice.gross],
                  ["Total discount", selectedInvoice.discount],
                  ["Net amount", selectedInvoice.net],
                  ["Advance amount", selectedInvoice.advance],
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="flex justify-between gap-4 text-sm"
                  >
                    <span className="text-slate-400">{label}</span>
                    <span className="font-medium tabular-nums text-slate-200">
                      {money(Number(value))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

