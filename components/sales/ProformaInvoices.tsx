"use client";

import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  Search,
  Upload,
  Download,
  FileText,
  FileCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  RefreshCw,
} from "lucide-react";

type PIProduct = {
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

type ProformaInvoice = {
  number: string;
  type: "PI" | "Retu PI";
  date: string;
  customer: string;
  customerCode: string;
  branch: string;
  salesperson: string;
  quantity: number;
  gross: number;
  discount: number;
  net: number;
  advance: number;
  products: PIProduct[];
};

const PAGE_SIZE = 10;

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
  }).format(value || 0);

const textValue = (value: unknown) =>
  value === null || value === undefined ? "" : String(value).trim();

const numberValue = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const dateValue = (value: unknown): string => {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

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

function parseRows(raw: Record<string, unknown>[]): PIProduct[] {
  return raw
    .filter((row) => textValue(row["PROFORMA INVOICE"]))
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

function groupProformaInvoices(rows: PIProduct[]): ProformaInvoice[] {
  const groups = new Map<string, PIProduct[]>();

  rows.forEach((row) => {
    const number = row["PROFORMA INVOICE"];
    const existing = groups.get(number) || [];

    existing.push(row);
    groups.set(number, existing);
  });

  return Array.from(groups.entries())
    .map(([number, products]) => {
      const first = products[0];

      const isReturn = /^retu\b/i.test(number);

      return {
        number,
        type: isReturn ? ("Retu PI" as const) : ("PI" as const),
        date: first.DATE,
        customer: first.CUSTOMER,
        customerCode: first["CUSTOMER CODE"],
        branch: first.BRANCH,
        salesperson: first.SALESPERSON,
        quantity: products.reduce((sum, item) => sum + item.QTY, 0),
        gross: products.reduce((sum, item) => sum + item.Gross, 0),
        discount: products.reduce(
          (sum, item) => sum + item["Total Discount"],
          0
        ),
        net: products.reduce(
          (sum, item) => sum + item["NET AMOUNT"],
          0
        ),
        advance: products.reduce(
          (sum, item) => sum + item["ADV AMOUNT"],
          0
        ),
        products,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

export default function ProformaInvoices() {
  const [rows, setRows] = useState<PIProduct[]>([]);
  const [fileName, setFileName] = useState("");
  const [filter, setFilter] = useState<"all" | "normal" | "return">("all");
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<ProformaInvoice | null>(null);
  const [error, setError] = useState("");

  const invoices = useMemo(
    () => groupProformaInvoices(rows),
    [rows]
  );

  const branches = useMemo(
    () =>
      [...new Set(rows.map((row) => row.BRANCH).filter(Boolean))].sort(),
    [rows]
  );

  const filteredInvoices = useMemo(() => {
    const query = search.toLowerCase().trim();

    return invoices.filter((invoice) => {
      const matchesType =
        filter === "all" ||
        (filter === "normal" && invoice.type === "PI") ||
        (filter === "return" && invoice.type === "Retu PI");

      const matchesSearch =
        !query ||
        [
          invoice.number,
          invoice.customer,
          invoice.customerCode,
          invoice.branch,
          invoice.salesperson,
          ...invoice.products.map((item) => item.PRODUCT),
          ...invoice.products.map((item) => item["PRODUCT CODE"]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query);

      const matchesBranch =
        branch === "all" || invoice.branch === branch;

      const matchesFrom = !fromDate || invoice.date >= fromDate;
      const matchesTo = !toDate || invoice.date <= toDate;

      return (
        matchesType &&
        matchesSearch &&
        matchesBranch &&
        matchesFrom &&
        matchesTo
      );
    });
  }, [invoices, filter, search, branch, fromDate, toDate]);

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
      count: filteredInvoices.length,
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

  const normalCount = invoices.filter((item) => item.type === "PI").length;
  const returnCount = invoices.filter(
    (item) => item.type === "Retu PI"
  ).length;

  const importExcel = async (file?: File) => {
    if (!file) return;

    setError("");

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];

      if (!worksheet) {
        throw new Error("No readable worksheet found.");
      }

      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(
        worksheet,
        { defval: "" }
      );

      const imported = parseRows(raw);

      if (!imported.length) {
        throw new Error(
          "No Proforma Invoice records found. Check the Excel column headings."
        );
      }

      setRows(imported);
      setFileName(file.name);
      setPage(1);
      setSelected(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Excel import failed."
      );
    }
  };

  const resetFilters = () => {
    setFilter("all");
    setSearch("");
    setBranch("all");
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

    XLSX.utils.book_append_sheet(
      workbook,
      worksheet,
      "Proforma Invoices"
    );

    XLSX.writeFile(workbook, "FactoryOS-Proforma-Invoices.xlsx");
  };

  const formatDate = (date: string) =>
    date
      ? new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "â€”";

  return (
    <div className="w-full min-w-0 space-y-5 text-white">
      {/* Heading */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
            SALES / PROFORMA INVOICES
          </div>
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">
            Proforma Invoices
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            Manage normal and return proforma invoices.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20">
            <Upload size={17} />
            Import Excel
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(event) => {
                importExcel(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </label>

          <button
            onClick={exportExcel}
            disabled={!filteredInvoices.length}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 transition hover:bg-white/10 disabled:opacity-40"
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

      {fileName && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3 text-sm">
          <FileCheck size={18} className="text-emerald-400" />
          <span className="text-slate-300">
            Imported: <strong className="text-white">{fileName}</strong>
          </span>
          <span className="ml-auto text-xs text-emerald-400">
            {rows.length} product rows
          </span>
        </div>
      )}

      {/* Proforma Type Filter */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Proforma Invoice Type
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Filter normal and return proforma invoices
          </p>
        </div>

        <select
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value as "all" | "normal" | "return");
            setPage(1);
          }}
          className="w-full rounded-xl border border-white/10 bg-[#101c18] px-4 py-3 text-sm text-white outline-none transition focus:border-emerald-500/50 sm:w-64"
        >
          <option value="all">
            All PI ({invoices.length})
          </option>
          <option value="normal">
            PI ({normalCount})
          </option>
          <option value="return">
            Retu PI ({returnCount})
          </option>
        </select>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: "Total PI", value: totals.count },
          { label: "Net amount", value: money(totals.net) },
          { label: "Advance amount", value: money(totals.advance) },
          { label: "Total quantity", value: money(totals.quantity) },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4"
          >
            <p className="text-sm text-slate-400">{item.label}</p>
            <p className="mt-3 text-xl font-semibold tabular-nums">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Records */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]">
        <div className="flex flex-col justify-between gap-2 border-b border-white/[0.07] p-5 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold">Proforma Invoice Records</h3>
            <p className="mt-1 text-xs text-slate-500">
              {filteredInvoices.length} records found
            </p>
          </div>

          <span className="text-xs text-slate-500">
            {filter === "all"
              ? "Showing all PI"
              : filter === "normal"
                ? "Showing normal PI"
                : "Showing return PI"}
          </span>
        </div>

        {/* Search and filters */}
        <div className="grid grid-cols-1 gap-3 border-b border-white/[0.07] p-5 md:grid-cols-2 xl:grid-cols-5">
          <div className="relative xl:col-span-2">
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
              placeholder="Search PI, customer, product..."
              className="w-full rounded-xl border border-white/10 bg-black/20 py-2.5 pl-10 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-emerald-500/50"
            />
          </div>

          <select
            value={branch}
            onChange={(event) => {
              setBranch(event.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none"
          >
            <option value="all">All branches</option>
            {branches.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <button
            onClick={resetFilters}
            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-slate-300 hover:bg-white/10"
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
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4">Date</th>
                <th className="px-5 py-4">Proforma invoice</th>
                <th className="px-5 py-4">Customer</th>
                <th className="px-5 py-4">Branch</th>
                <th className="px-5 py-4 text-right">Qty</th>
                <th className="px-5 py-4 text-right">Net amount</th>
                <th className="px-5 py-4 text-center">Products</th>
                <th className="px-5 py-4 text-center">Action</th>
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
                    <div className="mt-1">
                      <span
                        className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
                          invoice.type === "Retu PI"
                            ? "bg-amber-500/10 text-amber-300"
                            : "bg-blue-500/10 text-blue-300"
                        }`}
                      >
                        {invoice.type}
                      </span>
                    </div>
                  </td>

                  <td className="max-w-[240px] px-5 py-4">
                    <p className="truncate font-medium text-slate-200">
                      {invoice.customer || "â€”"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Code: {invoice.customerCode || "â€”"}
                    </p>
                  </td>

                  <td className="px-5 py-4 text-slate-300">
                    {invoice.branch || "â€”"}
                  </td>

                  <td className="px-5 py-4 text-right tabular-nums">
                    {money(invoice.quantity)}
                  </td>

                  <td className="px-5 py-4 text-right font-semibold tabular-nums">
                    {money(invoice.net)}
                  </td>

                  <td className="px-5 py-4 text-center text-slate-400">
                    {invoice.products.length}
                  </td>

                  <td className="px-5 py-4 text-center">
                    <button
                      onClick={() => setSelected(invoice)}
                      className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                    >
                      <Eye size={14} />
                      View
                    </button>
                  </td>
                </tr>
              ))}

              {!paginatedInvoices.length && (
                <tr>
                  <td colSpan={8} className="px-5 py-16 text-center">
                    <FileText
                      size={28}
                      className="mx-auto mb-3 text-slate-600"
                    />
                    <p className="font-medium text-slate-300">
                      No proforma invoices found
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Import your Excel file or change your filters.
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
            {filteredInvoices.length} records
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

      {/* Details panel */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            className="flex h-full w-full flex-col border-l border-white/10 bg-[#0b1511] shadow-2xl md:w-[70vw] md:max-w-[70vw]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 p-6">
              <div>
                <p className="text-xs uppercase tracking-widest text-emerald-400">
                  Proforma Invoice Details
                </p>
                <h3 className="mt-2 text-xl font-semibold">
                  {selected.number}
                </h3>
                <span
                  className={`mt-2 inline-block rounded-md px-2 py-1 text-xs ${
                    selected.type === "Retu PI"
                      ? "bg-amber-500/10 text-amber-300"
                      : "bg-blue-500/10 text-blue-300"
                  }`}
                >
                  {selected.type}
                </span>
              </div>

              <button
                onClick={() => setSelected(null)}
                className="rounded-lg border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X size={19} />
              </button>
            </div>

            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  ["PI Date", formatDate(selected.date)],
                  ["Branch", selected.branch || "â€”"],
                  ["Salesperson", selected.salesperson || "â€”"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4"
                  >
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="mt-2 text-sm font-medium text-slate-200">
                      {value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-5">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <p className="text-xs text-slate-500">Customer Name</p>
                    <p className="mt-2 font-semibold">
                      {selected.customer || "â€”"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Customer Code</p>
                    <p className="mt-2 font-medium">
                      {selected.customerCode || "â€”"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead className="bg-white/[0.04] text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Code</th>
                      <th className="px-4 py-3">Classification</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Rate</th>
                      <th className="px-4 py-3 text-right">Net amount</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/[0.06]">
                    {selected.products.map((product, index) => (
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
                        <td className="px-4 py-3 text-xs text-emerald-300">
                          {product["PRODUCT CLASSIFICATION"] || "â€”"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {money(product.QTY)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {money(product.Rate)}
                        </td>
                        <td className="px-4 py-3 text-right font-medium">
                          {money(product["NET AMOUNT"])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="ml-auto max-w-sm space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.03] p-5">
                {[
                  ["Gross amount", selected.gross],
                  ["Total discount", selected.discount],
                  ["Net amount", selected.net],
                  ["Advance amount", selected.advance],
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


