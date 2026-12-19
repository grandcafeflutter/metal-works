

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  Search,
  Upload,
  Download,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  LoaderCircle,
  RefreshCw,
  CalendarDays,
  BarChart3,
  Filter,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

type SalesRow = {
  DATE: string;
  "SALES INVOICE": string;
  "INVOICE TYPE": string;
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
  "PRODUCT ID"?: string;
  CATEGORY?: string;
  "CATEGORY TYPE"?: string;
  "CLASSIFICATION TYPE"?: string;
  "MODEL / PART NUMBER"?: string;
  "MODEL/PART NUMBER"?: string;
  "MODEL PART NUMBER"?: string;
  DESCRIPTION?: string;
  "INSTALLATION PRICE"?: number;
  Helper: string;
};

type Invoice = {
  number: string;
  invoiceType: string;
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

type PendingImport = {
  rows: SalesRow[];
  duplicateInvoiceNumbers: string[];
  replacingCount: number;
};

const PAGE_SIZE = 100;
const DATABASE_PAGE_SIZE = 1000;
const UPLOAD_BATCH_SIZE = 500;

const money = (value: number) =>
  new Intl.NumberFormat("en-AE", {
    maximumFractionDigits: 2,
  }).format(value || 0);

const amount = (value: number) =>
  `SAR ${new Intl.NumberFormat("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0)}`;

function CurrencyAmount({ value }: { value: number }) {
  return (
    <>
      <span className="text-slate-500">SAR</span>{" "}{money(value)}
    </>
  );
}

function SearchableFilter({ options, value, placeholder, onChange }: { options: string[]; value: string[]; placeholder: string; onChange: (value: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, []);

  const matches = options
    .filter((option) => option.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 100);

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <div className="flex items-center rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5">
        <Search size={15} className="mr-2 shrink-0 text-slate-500" />
        <input
          value={open ? query : value.length === 1 ? value[0] : value.length > 1 ? `${value.length} selected` : ""}
          onFocus={() => { setOpen(true); setQuery(""); }}
          onChange={(event) => { setOpen(true); setQuery(event.target.value); }}
          placeholder={`All ${placeholder}`}
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-500"
        />
        {value.length > 0 && (
          <button onClick={() => { onChange([]); setQuery(""); }} className="ml-2 text-slate-500 hover:text-white" aria-label={`Clear ${placeholder}`}>
            <X size={14} />
          </button>
        )}
      </div>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#102019] p-1 shadow-2xl">
          {matches.length ? matches.map((option) => (
            <button key={option} onMouseDown={(event) => event.preventDefault()} onClick={() => onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option])} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-emerald-400/10 hover:text-white">
              <span className={`flex h-4 w-4 items-center justify-center rounded border ${value.includes(option) ? "border-emerald-400 bg-emerald-400 text-[#07130d]" : "border-white/20"}`}>{value.includes(option) ? "✓" : ""}</span>
              {option}
            </button>
          )) : <p className="px-3 py-3 text-sm text-slate-500">No matches found</p>}
          {matches.length === 100 && <p className="px-3 py-2 text-xs text-slate-600">Type to narrow the results</p>}
        </div>
      )}
    </div>
  );
}

const dateValue = (value: unknown): string => {
  const formatCalendarDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  if (value instanceof Date) return formatCalendarDate(value);

  if (typeof value === "number") {
    const date = XLSX.SSF.parse_date_code(value);
    if (date) {
      return `${date.y}-${String(date.m).padStart(2, "0")}-${String(
        date.d
      ).padStart(2, "0")}`;
    }
  }

  if (value) {
    const raw = String(value).trim();
    const isoDate = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoDate) return `${isoDate[1]}-${String(Number(isoDate[2])).padStart(2, "0")}-${String(Number(isoDate[3])).padStart(2, "0")}`;
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return formatCalendarDate(parsed);
  }

  return "";
};

const numberValue = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const textValue = (value: unknown): string =>
  value === null || value === undefined ? "" : String(value).trim();

const filterOptionValue = (value: unknown): string => textValue(value) || "Unspecified";

const displayValue = (value: unknown, fallback = "-"): string => {
  const text = textValue(value);
  return !text || /[Ã�]/.test(text) ? fallback : text;
};

function parseRows(rawRows: Record<string, unknown>[]): SalesRow[] {
  return rawRows
    .filter((row) => textValue(row["SALES INVOICE"] || row["Sales Invoice"]))
    .map((row) => ({
      DATE: dateValue(row.DATE ?? row.Date),
      "SALES INVOICE": textValue(row["SALES INVOICE"] ?? row["Sales Invoice"]),
      "INVOICE TYPE": textValue(row["Invoice Type"] || row["INVOICE TYPE"]) || "Product",
      "PROFORMA INVOICE": textValue(row["PROFORMA INVOICE"] ?? row["Proforma Invoice"]),
      "CUSTOMER CODE": textValue(row["CUSTOMER CODE"] ?? row["Customer Code"]),
      CUSTOMER: textValue(row.CUSTOMER ?? row["Customer name"] ?? row.Customer),
      "PRODUCT CODE": textValue(row["PRODUCT CODE"] ?? row["Product Code"]),
      "PRODUCT TYPE": textValue(row["PRODUCT TYPE"]),
      PRODUCT: textValue(row.PRODUCT ?? row.Product),
      QTY: numberValue(row.QTY ?? row["Qty."] ?? row.Qty),
      Rate: numberValue(row.Rate),
      Gross: numberValue(row.Gross),
      "Total Discount": numberValue(row["Total Discount"]),
      "NET AMOUNT": numberValue(row["NET AMOUNT"] ?? row["Net Amount"]),
      "ADV AMOUNT": numberValue(row["ADV AMOUNT"]),
      BRANCH: textValue(row.BRANCH ?? row.Branch),
      SALESPERSON: textValue(
        row.SALESPERSON ??
          row["SALES PERSON"] ??
          row.Salesperson ??
          row["Sales Person"]
      ),
      MANUFACTURER: textValue(row.MANUFACTURER ?? row.MANUFACTURE),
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
      invoiceType: first["INVOICE TYPE"],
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

function groupInvoiceProducts(products: SalesRow[]): SalesRow[] {
  const grouped = new Map<string, SalesRow>();

  products.forEach((product) => {
    const key = [
      product["PRODUCT CODE"],
      product.PRODUCT,
      product["PRODUCT TYPE"],
      product.Rate,
      product.MANUFACTURER,
    ].join("|");

    const existing = grouped.get(key);

    if (!existing) {
      grouped.set(key, { ...product });
      return;
    }

    existing.QTY += product.QTY;
    existing.Gross += product.Gross;
    existing["Total Discount"] += product["Total Discount"];
    existing["NET AMOUNT"] += product["NET AMOUNT"];
    existing["ADV AMOUNT"] += product["ADV AMOUNT"];
  });

  return Array.from(grouped.values());
}

export default function SalesInvoicesPage({ yearFilter = "all", monthFilter = "all" }: { yearFilter?: string; monthFilter?: string }) {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [rows, setRows] = useState<SalesRow[]>([]);
  const [search, setSearch] = useState("");
  const [branch, setBranch] = useState("all");
  const [manufacturer, setManufacturer] = useState("all");
  const [classification, setClassification] = useState("all");
  const [branchSelections, setBranchSelections] = useState<string[]>([]);
  const [manufacturerSelections, setManufacturerSelections] = useState<string[]>([]);
  const [classificationSelections, setClassificationSelections] = useState<string[]>([]);
  const [classificationTypeSelections, setClassificationTypeSelections] = useState<string[]>([]);
  const [customerSelections, setCustomerSelections] = useState<string[]>([]);
  const [productTypeSelections, setProductTypeSelections] = useState<string[]>([]);
  const [invoiceTypeSelections, setInvoiceTypeSelections] = useState<string[]>([]);
  const [piFilter, setPiFilter] = useState<"all" | "normal" | "return">(
    "all"
  );
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [dateFilterOpen, setDateFilterOpen] = useState(false);
  const [advancedFiltersOpen, setAdvancedFiltersOpen] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [overviewPreset, setOverviewPreset] = useState<
    "all" | "today" | "week" | "month" | "year" | "custom"
  >("all");
  const [overviewFromDate, setOverviewFromDate] = useState("");
  const [overviewToDate, setOverviewToDate] = useState("");
  const [overviewBranch, setOverviewBranch] = useState("all");
  const [overviewManufacturer, setOverviewManufacturer] = useState("all");
  const [overviewClassification, setOverviewClassification] = useState("all");
  const [overviewProductType, setOverviewProductType] = useState("all");
  const [overviewSalesperson, setOverviewSalesperson] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedInvoice, setSelectedInvoice] =
    useState<Invoice | null>(null);
  const [error, setError] = useState("");
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState("");
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [isExportingOverviewPdf, setIsExportingOverviewPdf] = useState(false);

  useEffect(() => {
    let active = true;

    const loadSavedRows = async () => {
      const { count, error: countError } = await supabase
        .from("sales_invoice_rows")
        .select("id", { count: "exact", head: true })
        .contains("row_data", { "INVOICE TYPE": "Product" });
      if (countError) {
        if (active) setError(`Unable to load saved sales data: ${countError.message}`);
        return;
      }

      const offsets = Array.from({ length: Math.ceil((count ?? 0) / DATABASE_PAGE_SIZE) }, (_, index) => index * DATABASE_PAGE_SIZE);
      const results = await Promise.all(offsets.map((offset) => supabase
        .from("sales_invoice_rows")
        .select("row_data")
        .contains("row_data", { "INVOICE TYPE": "Product" })
        .order("created_at", { ascending: true })
        .range(offset, offset + DATABASE_PAGE_SIZE - 1)));
      const failed = results.find((result) => result.error);
      if (failed?.error) {
        if (active) setError(`Unable to load saved sales data: ${failed.error.message}`);
        return;
      }
      if (!active) return;
      const savedRows = results.flatMap((result) => (result.data ?? []).map((record) => {
        const row = record.row_data as SalesRow & Record<string, unknown>;
        return {
          ...row,
          SALESPERSON: row.SALESPERSON || row["SALES PERSON"] || row.Salesperson || row["Sales Person"] || "",
        } as SalesRow;
      }))
        .filter((row) => row && row["SALES INVOICE"] && row["INVOICE TYPE"] === "Product");

      // Invoice imports may not contain the catalogue fields. Enrich them from
      // the master Products table using the product code before building the
      // filter options and invoice groups.
      const productCodes = [
        ...new Set(
          savedRows
            .map((row) => String(row["PRODUCT CODE"] ?? "").trim())
            .filter(Boolean)
        ),
      ];
      const productMap = new Map<
        string,
        {
          product_classification: string | null;
          classification_type: string | null;
          product_type: string | null;
          manufacturer: string | null;
        }
      >();

      for (let index = 0; index < productCodes.length; index += 500) {
        const { data: productRows, error: productError } = await supabase
          .from("products")
          .select(
            "product_code, product_classification, classification_type, product_type, manufacturer"
          )
          .in("product_code", productCodes.slice(index, index + 500));
        if (productError) {
          if (active) setError(`Unable to connect invoice products: ${productError.message}`);
          return;
        }
        (productRows ?? []).forEach((product) => {
          productMap.set(String(product.product_code).trim().toUpperCase(), product);
        });
      }

      const enrichedRows = savedRows.map((row) => {
        const product = productMap.get(
          String(row["PRODUCT CODE"] ?? "").trim().toUpperCase()
        );
        if (!product) return { ...row, "CLASSIFICATION TYPE": "Unspecified" };

        return {
          ...row,
          "PRODUCT CLASSIFICATION":
            row["PRODUCT CLASSIFICATION"] || product.product_classification || "",
          "CLASSIFICATION TYPE":
            product.classification_type || "Unspecified",
          "PRODUCT TYPE": row["PRODUCT TYPE"] || product.product_type || "",
          MANUFACTURER: row.MANUFACTURER || product.manufacturer || "",
        };
      });

      setRows(enrichedRows);
    };

    void loadSavedRows();
    return () => {
      active = false;
    };
  }, [supabase]);

  const invoices = useMemo(() => groupInvoices(rows), [rows]);

  const branches = useMemo(
    () => [...new Set(rows.map((row) => filterOptionValue(row.BRANCH)))].sort(),
    [rows]
  );

  const manufacturers = useMemo(
    () =>
      [...new Set(rows.map((row) => filterOptionValue(row.MANUFACTURER)))].sort(),
    [rows]
  );

  const classifications = useMemo(
    () =>
      [
        ...new Set(
          rows.map((row) => filterOptionValue(row["PRODUCT CLASSIFICATION"]))
        ),
      ].sort(),
    [rows]
  );

  const productTypes = useMemo(
    () => [...new Set(rows.map((row) => filterOptionValue(row["PRODUCT TYPE"])))].sort(),
    [rows]
  );

  const customers = useMemo(
    () => [...new Set(rows.map((row) => filterOptionValue(row.CUSTOMER)))].sort(),
    [rows]
  );

  const classificationTypes = useMemo(
    () => [...new Set(rows.map((row) => filterOptionValue(row["CLASSIFICATION TYPE"])))].sort(),
    [rows]
  );

  const salespeople = useMemo(
    () => [...new Set(rows.map((row) => filterOptionValue(row.SALESPERSON)))].sort(),
    [rows]
  );

  const invoiceTypes = useMemo(
    () => [...new Set(rows.map((row) => filterOptionValue(row["INVOICE TYPE"])))].sort(),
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
        branchSelections.length === 0 || branchSelections.includes(filterOptionValue(invoice.branch));

      const matchesCustomer =
        customerSelections.length === 0 || customerSelections.includes(filterOptionValue(invoice.customer));

      const matchesManufacturer =
        manufacturerSelections.length === 0 ||
        invoice.products.some((product) => manufacturerSelections.includes(filterOptionValue(product.MANUFACTURER)));

      const matchesClassification =
        classificationSelections.length === 0 ||
        invoice.products.some((product) => classificationSelections.includes(filterOptionValue(product["PRODUCT CLASSIFICATION"])));

      const matchesClassificationType =
        classificationTypeSelections.length === 0 ||
        invoice.products.some((product) => classificationTypeSelections.includes(filterOptionValue(product["CLASSIFICATION TYPE"])));

      const matchesProductType =
        productTypeSelections.length === 0 ||
        invoice.products.some((product) => productTypeSelections.includes(filterOptionValue(product["PRODUCT TYPE"])));

      const matchesInvoiceType =
        invoiceTypeSelections.length === 0 || invoiceTypeSelections.includes(invoice.invoiceType);

      const isReturnPi = /^retu\b/i.test(invoice.proforma);
      const matchesPi =
        piFilter === "all" ||
        (piFilter === "return" && isReturnPi) ||
        (piFilter === "normal" && !isReturnPi);

      const matchesFrom = !fromDate || invoice.date >= fromDate;
      const matchesTo = !toDate || invoice.date <= toDate;
      const matchesHeaderYear = yearFilter === "all" || invoice.date.slice(0, 4) === yearFilter;
      const matchesHeaderMonth = monthFilter === "all" || invoice.date.slice(5, 7) === monthFilter;

      return (
        matchesSearch &&
        matchesBranch &&
        matchesCustomer &&
        matchesManufacturer &&
        matchesClassification &&
        matchesClassificationType &&
        matchesProductType &&
        matchesInvoiceType &&
        matchesPi &&
        matchesFrom &&
        matchesTo
        && matchesHeaderYear
        && matchesHeaderMonth
      );
    });
  }, [
    invoices,
    search,
    branchSelections,
    customerSelections,
    manufacturerSelections,
    classificationSelections,
    classificationTypeSelections,
    productTypeSelections,
    invoiceTypeSelections,
    piFilter,
    fromDate,
    toDate,
    yearFilter,
    monthFilter,
  ]);

  const invoiceOverview = useMemo(() => ({
    invoiceCount: filteredInvoices.length,
    customerCount: new Set(filteredInvoices.map((invoice) => invoice.customer).filter(Boolean)).size,
    netAmount: filteredInvoices.reduce((sum, invoice) => sum + invoice.net, 0),
  }), [filteredInvoices]);

  const overviewInvoices = useMemo(() => {
    const toISODate = (date: Date) => {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, "0");
      const day = String(date.getDate()).padStart(2, "0");
      return year + "-" + month + "-" + day;
    };

    const today = new Date();
    const todayString = toISODate(today);

    let from = "";
    let to = "";

    if (overviewPreset === "today") {
      from = todayString;
    } else if (overviewPreset === "week") {
      const monday = new Date(today);
      const day = monday.getDay();
      monday.setDate(monday.getDate() - (day === 0 ? 6 : day - 1));
      from = toISODate(monday);
    } else if (overviewPreset === "month") {
      from = toISODate(
        new Date(today.getFullYear(), today.getMonth(), 1)
      );
    } else if (overviewPreset === "year") {
      from = today.getFullYear() + "-01-01";
    } else if (overviewPreset === "custom") {
      from = overviewFromDate;
      to = overviewToDate;
    }

    return filteredInvoices.filter((invoice) => {
      if (!invoice.date) return false;
      if (from && invoice.date < from) return false;
      if (to && invoice.date > to) return false;
      if (overviewBranch !== "all" && invoice.branch !== overviewBranch) return false;
      if (overviewSalesperson !== "all" && invoice.salesperson !== overviewSalesperson) return false;
      if (overviewManufacturer !== "all" && !invoice.products.some((product) => product.MANUFACTURER === overviewManufacturer)) return false;
      if (overviewClassification !== "all" && !invoice.products.some((product) => product["PRODUCT CLASSIFICATION"] === overviewClassification)) return false;
      if (overviewProductType !== "all" && !invoice.products.some((product) => product["PRODUCT TYPE"] === overviewProductType)) return false;
      return true;
    });
  }, [
    filteredInvoices,
    overviewPreset,
    overviewFromDate,
    overviewToDate,
    overviewBranch,
    overviewManufacturer,
    overviewClassification,
    overviewProductType,
    overviewSalesperson,
  ]);

  const overview = useMemo(() => {
    const total = (
      key: "gross" | "discount" | "net" | "advance" | "quantity"
    ) =>
      overviewInvoices.reduce((sum, invoice) => sum + invoice[key], 0);

    const groupBy = (
      key: "branch" | "manufacturer" | "classification" | "productType"
    ) => {
      const groups = new Map<
        string,
        { name: string; amount: number; count: number }
      >();

      overviewInvoices.forEach((invoice) => {
        invoice.products.forEach((product) => {
          const name =
            key === "branch"
              ? product.BRANCH
              : key === "manufacturer"
                ? product.MANUFACTURER
                : key === "classification"
                  ? product["PRODUCT CLASSIFICATION"]
                  : product["PRODUCT TYPE"];

          const label = name || "Unspecified";
          const current = groups.get(label) || {
            name: label,
            amount: 0,
            count: 0,
          };

          current.amount += product["NET AMOUNT"];
          current.count += 1;
          groups.set(label, current);
        });
      });

      return Array.from(groups.values()).sort(
        (a, b) => b.amount - a.amount
      );
    };

    const salespersonGroups = new Map<string, { name: string; amount: number; count: number }>();
    overviewInvoices.forEach((invoice) => {
      const label = invoice.salesperson?.trim() || "Unspecified";
      const current = salespersonGroups.get(label) || { name: label, amount: 0, count: 0 };
      current.amount += invoice.net;
      current.count += 1;
      salespersonGroups.set(label, current);
    });

    const productGroups = new Map<string, { name: string; amount: number; count: number; quantity: number }>();
    overviewInvoices.forEach((invoice) => {
      invoice.products.forEach((product) => {
        const productName = String(product.PRODUCT || "Unnamed product").trim();
        const code = String(product["PRODUCT CODE"] || "").trim();
        const label = code ? `${productName} (${code})` : productName;
        const current = productGroups.get(label) || { name: label, amount: 0, count: 0, quantity: 0 };
        current.amount += Number(product["NET AMOUNT"]) || 0;
        current.count += 1;
        current.quantity += Number(product.QTY) || 0;
        productGroups.set(label, current);
      });
    });

    const monthly = new Map<string, number>();

    overviewInvoices.forEach((invoice) => {
      const month = invoice.date ? invoice.date.slice(0, 7) : "Unknown";
      monthly.set(month, (monthly.get(month) || 0) + invoice.net);
    });

    const normalCount = overviewInvoices.filter(
      (invoice) => !/^retu\b/i.test((invoice.proforma || "").trim())
    ).length;

    const returnCount = overviewInvoices.length - normalCount;
    const customerKeys = new Set(
      overviewInvoices.map((invoice) =>
        invoice.customerCode?.trim() || invoice.customer?.trim() || "Unspecified"
      )
    );
    const net = total("net");
    const advance = total("advance");

    return {
      invoiceCount: overviewInvoices.length,
      customerCount: customerKeys.size,
      productCount: overviewInvoices.reduce(
        (sum, invoice) => sum + invoice.products.length,
        0
      ),
      quantity: total("quantity"),
      gross: total("gross"),
      discount: total("discount"),
      net,
      advance,
      balance: net - advance,
      normalCount,
      returnCount,
      monthlySales: Array.from(monthly.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, amount]) => ({ month, amount })),
      branches: groupBy("branch"),
      manufacturers: groupBy("manufacturer"),
      classifications: groupBy("classification"),
      productTypes: groupBy("productType"),
      salespeople: Array.from(salespersonGroups.values()).sort((a, b) => b.amount - a.amount),
      products: Array.from(productGroups.values()).sort((a, b) => b.amount - a.amount).slice(0, 15),
      piTypes: [
        { name: "Normal PI", value: normalCount },
        { name: "Retu PI", value: returnCount },
      ],
    };
  }, [overviewInvoices]);

  const countOverviewFilterValue = (
    key: "branch" | "manufacturer" | "classification" | "productType" | "salesperson",
    value?: string
  ) => {
    const orderNumbers = new Set<string>();

    rows.forEach((row) => {
      const matchesOtherFilters =
        (key === "branch" || overviewBranch === "all" || row.BRANCH === overviewBranch) &&
        (key === "manufacturer" || overviewManufacturer === "all" || row.MANUFACTURER === overviewManufacturer) &&
        (key === "classification" || overviewClassification === "all" || row["PRODUCT CLASSIFICATION"] === overviewClassification) &&
        (key === "productType" || overviewProductType === "all" || row["PRODUCT TYPE"] === overviewProductType) &&
        (key === "salesperson" || overviewSalesperson === "all" || row.SALESPERSON === overviewSalesperson);
      const matches =
        matchesOtherFilters && (!value ||
        (key === "branch" && row.BRANCH === value) ||
        (key === "manufacturer" && row.MANUFACTURER === value) ||
        (key === "classification" && row["PRODUCT CLASSIFICATION"] === value) ||
        (key === "productType" && row["PRODUCT TYPE"] === value) ||
        (key === "salesperson" && row.SALESPERSON === value));

      if (matches && row["SALES INVOICE"]) orderNumbers.add(row["SALES INVOICE"]);
    });

    return orderNumbers.size;
  };

  const chartColors = [
    "#10b981",
    "#34d399",
    "#6ee7b7",
    "#a7f3d0",
    "#059669",
    "#047857",
  ];

  const totalPages = Math.max(
    1,
    Math.ceil(filteredInvoices.length / PAGE_SIZE)
  );

  const paginatedInvoices = filteredInvoices.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  const commitImport = async (importedRows: SalesRow[], duplicateInvoiceNumbers: string[]) => {
    const invoiceNumbers = [...new Set(duplicateInvoiceNumbers)];
    if (invoiceNumbers.length) {
      for (let index = 0; index < invoiceNumbers.length; index += DATABASE_PAGE_SIZE) {
        const invoiceBatch = invoiceNumbers.slice(index, index + DATABASE_PAGE_SIZE);
        const { error: deleteError } = await supabase
          .from("sales_invoice_rows")
          .delete()
          .in("invoice_number", invoiceBatch)
          .not("row_data->>INVOICE TYPE", "eq", "Spare Parts");
        if (deleteError) throw deleteError;
      }
    }

    try {
      for (let index = 0; index < importedRows.length; index += UPLOAD_BATCH_SIZE) {
        const batch = importedRows.slice(index, index + UPLOAD_BATCH_SIZE);
        setImportProgress(`Uploading ${Math.min(index + batch.length, importedRows.length).toLocaleString()} of ${importedRows.length.toLocaleString()} rows...`);
        const { error: insertError } = await supabase
          .from("sales_invoice_rows")
          .insert(batch.map((row) => ({ invoice_number: row["SALES INVOICE"], row_data: row })));
        if (insertError) throw insertError;
      }
      setImportProgress("Refreshing product sales counts...");
      const { error: summaryError } = await supabase.rpc("refresh_product_sales_summary");
      if (summaryError) throw summaryError;

      const customers = new Map<string, { customer_code: string; customer_name: string }>();
      importedRows.forEach((row) => {
        const customerCode = row["CUSTOMER CODE"] || row.CUSTOMER || "UNSPECIFIED";
        customers.set(customerCode, {
          customer_code: customerCode,
          customer_name: row.CUSTOMER || "Unspecified",
        });

      });

      const { error: customerInsertError } = await supabase
        .from("customers")
        .upsert(Array.from(customers.values()), { onConflict: "customer_code" });
      if (customerInsertError) throw customerInsertError;

      const importedInvoiceNumbers = new Set(importedRows.map((row) => row["SALES INVOICE"]));
      setRows((current) => [
        ...current.filter((row) => !importedInvoiceNumbers.has(row["SALES INVOICE"])),
        ...importedRows,
      ]);
      setPage(1);
      setSelectedInvoice(null);
      setImportProgress("");
      setPendingImport(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to import this file."
      );
      setImportProgress("");
    } finally {
      setIsImporting(false);
    }
  };

  const handleImport = async (file?: File) => {
    if (!file) return;

    setError("");
    setIsImporting(true);
    setImportProgress("Checking Excel file...");

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { cellDates: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];

      if (!worksheet) throw new Error("The selected workbook has no readable worksheet.");

      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: "" });
      const importedRows = parseRows(raw);
      if (!importedRows.length) throw new Error("No sales invoice records found. Please check the Excel column headings.");

      const invoiceNumbers = [...new Set(importedRows.map((row) => row["SALES INVOICE"]).filter(Boolean))];
      const existingRows: { invoice_number: string | null }[] = [];
      for (let index = 0; index < invoiceNumbers.length; index += DATABASE_PAGE_SIZE) {
        const invoiceBatch = invoiceNumbers.slice(index, index + DATABASE_PAGE_SIZE);
        const { data, error: existingError } = await supabase
          .from("sales_invoice_rows")
          .select("invoice_number, row_data")
          .in("invoice_number", invoiceBatch)
          .not("row_data->>INVOICE TYPE", "eq", "Spare Parts");
        if (existingError) throw existingError;
        existingRows.push(...((data ?? []) as { invoice_number: string | null }[]));
      }

      const duplicateInvoiceNumbers = [...new Set(existingRows.map((row) => row.invoice_number).filter((value): value is string => Boolean(value)))];
      const replacingCount = existingRows.length;
      setImportProgress("");
      if (duplicateInvoiceNumbers.length) {
        setPendingImport({ rows: importedRows, duplicateInvoiceNumbers, replacingCount });
      } else {
        await commitImport(importedRows, []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to import this file.");
      setImportProgress("");
    } finally {
      setIsImporting(false);
    }
  };

  const resetFilters = () => {
    setSearch("");
    setBranch("all");
    setManufacturer("all");
    setClassification("all");
    setBranchSelections([]);
    setManufacturerSelections([]);
    setClassificationSelections([]);
    setCustomerSelections([]);
    setProductTypeSelections([]);
    setInvoiceTypeSelections([]);
    setPiFilter("all");
    setFromDate("");
    setToDate("");
    setDateFilterOpen(false);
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

  const downloadSampleExcel = () => {
    const sampleRows = [
      {
        DATE: "2026-01-15",
        "SALES INVOICE": "SI-000001",
        "Invoice Type": "Product",
        "PROFORMA INVOICE": "PI-000001",
        "CUSTOMER CODE": "CUS-0001",
        CUSTOMER: "Sample Customer",
        "PRODUCT CODE": "PRD-0001",
        "PRODUCT TYPE": "Equipment",
        PRODUCT: "Sample Product",
        QTY: 1,
        Rate: 1000,
        Gross: 1000,
        "Total Discount": 0,
        "NET AMOUNT": 1000,
        "ADV AMOUNT": 500,
        BRANCH: "Riyadh",
        SALESPERSON: "Sample Salesperson",
        MANUFACTURER: "Sample Manufacturer",
        "PRODUCT CLASSIFICATION": "Manufacturing",
        Helper: "",
      },
    ];
    const instructions = [
      { FIELD: "DATE", DETAILS: "Invoice date in YYYY-MM-DD format" },
      { FIELD: "SALES INVOICE", DETAILS: "Required; one row per invoice product" },
      { FIELD: "Invoice Type", DETAILS: "Required; use Product or Spare Parts" },
      { FIELD: "PRODUCT CODE", DETAILS: "Use the existing product code from the Products catalogue" },
      { FIELD: "QTY", DETAILS: "Quantity sold" },
      { FIELD: "Rate", DETAILS: "Unit selling price" },
      { FIELD: "NET AMOUNT", DETAILS: "Net line amount after discount" },
      { FIELD: "ADV AMOUNT", DETAILS: "Advance amount received" },
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(sampleRows), "Sales Invoices");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(instructions), "Instructions");
    XLSX.writeFile(workbook, "FactoryOS-Sales-Invoice-Sample.xlsx");
  };

  const exportOverviewPdf = async () => {
    if (!overviewInvoices.length) {
      setError("There is no overview data to export.");
      return;
    }

    setIsExportingOverviewPdf(true);
    try {
      const [{ jsPDF }, html2canvas] = await Promise.all([
        import("jspdf"),
        import("html2canvas").then((module) => module.default),
      ]);
      const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 14;
      const contentWidth = pageWidth - margin * 2;
      const footerReserve = 18;
      const createdAt = new Date().toLocaleDateString("en-GB", {
        day: "2-digit", month: "short", year: "numeric",
      }).toUpperCase();

      let logoData: string | null = null;
      try {
        const response = await fetch("/images/factory-logo.png");
        if (response.ok) {
          const blob = await response.blob();
          logoData = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        }
      } catch {
        // The report can still be generated without a logo.
      }

      let pageNumber = 1;
      const addLetterhead = () => {
        pdf.setFillColor(7, 40, 29);
        pdf.rect(0, 0, pageWidth, 31, "F");
        if (logoData) {
          try { pdf.addImage(logoData, "PNG", margin, 6, 18, 18, undefined, "FAST"); } catch { /* optional logo */ }
        }
        pdf.setTextColor(255, 255, 255);
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(15);
        pdf.text("FACTORY COMPANY LLP", margin + (logoData ? 23 : 0), 15);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.setTextColor(197, 220, 210);
        pdf.text("SALES ANALYTICS", margin + (logoData ? 23 : 0), 21);
        pdf.setTextColor(255, 255, 255);
        pdf.text(`PDF CREATED: ${createdAt}`, pageWidth - margin, 13, { align: "right" });
        pdf.setDrawColor(16, 185, 129);
        pdf.setLineWidth(0.8);
        pdf.line(margin, 34, pageWidth - margin, 34);
        pdf.setTextColor(110, 120, 115);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.text("FACTORYOS  |  CONFIDENTIAL BUSINESS REPORT", margin, pageHeight - 8);
        pdf.text(`Page ${pageNumber}`, pageWidth - margin, pageHeight - 8, { align: "right" });
      };

      const newContentPage = () => {
        pdf.addPage();
        pageNumber += 1;
        addLetterhead();
        return 45;
      };

      addLetterhead();
      let y = 45;
      pdf.setTextColor(20, 45, 35);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(19);
      pdf.text("SALES OVERVIEW REPORT", pageWidth / 2, y, { align: "center" });
      y += 7;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(90, 105, 98);
      const periodLabels: Record<string, string> = {
        all: "All dates", today: "Today", week: "This week", month: "This month",
        year: "This year", custom: `${overviewFromDate || "Start"} to ${overviewToDate || "End"}`,
      };
      pdf.text(`Report period: ${periodLabels[overviewPreset]}`, pageWidth / 2, y, { align: "center" });
      y += 5;

      const activeFilters = [
        branch !== "all" ? `Branch: ${branch}` : "",
        manufacturer !== "all" ? `Manufacturer: ${manufacturer}` : "",
        classification !== "all" ? `Classification: ${classification}` : "",
        piFilter === "normal" ? "PI: Normal" : piFilter === "return" ? "PI: Retu PI" : "",
        search.trim() ? `Search: ${search.trim()}` : "",
        fromDate || toDate ? `Table dates: ${fromDate || "Any"} - ${toDate || "Any"}` : "",
      ].filter(Boolean);
      if (activeFilters.length) {
        pdf.setFontSize(7.5);
        const filterLines = pdf.splitTextToSize(`Applied filters: ${activeFilters.join("  |  ")}`, contentWidth);
        pdf.text(filterLines, margin, y);
        y += filterLines.length * 3.5 + 3;
      } else {
        y += 2;
      }

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(20, 45, 35);
      pdf.text("FINANCIAL SUMMARY", margin, y);
      y += 4;
      const summary = [
        ["Total invoices", money(overview.invoiceCount)],
        ["Product rows", money(overview.productCount)],
        ["Total quantity", money(overview.quantity)],
        ["Gross amount", amount(overview.gross)],
        ["Total discount", amount(overview.discount)],
        ["Net sales", amount(overview.net)],
        ["Advance received", amount(overview.advance)],
        ["Balance", amount(overview.balance)],
      ];
      autoTable(pdf, {
        startY: y,
        head: [["Metric", "Value", "Metric", "Value"]],
        body: [
          [summary[0][0], summary[0][1], summary[1][0], summary[1][1]],
          [summary[2][0], summary[2][1], summary[3][0], summary[3][1]],
          [summary[4][0], summary[4][1], summary[5][0], summary[5][1]],
          [summary[6][0], summary[6][1], summary[7][0], summary[7][1]],
        ],
        theme: "grid",
        styles: { font: "helvetica", fontSize: 8, cellPadding: 3, textColor: [45, 60, 52], lineColor: [220, 230, 224] },
        headStyles: { fillColor: [7, 105, 72], textColor: 255, fontStyle: "bold" },
        alternateRowStyles: { fillColor: [244, 249, 246] },
        margin: { left: margin, right: margin },
      });
      y = (pdf as any).lastAutoTable.finalY + 7;

      // Keep the PI table directly below its heading and advance y after the table.
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(20, 45, 35);
      pdf.text("PI DISTRIBUTION", margin, y);
      y += 3;
      autoTable(pdf, {
        startY: y,
        head: [["PI Type", "Invoice Count"]],
        body: [["Normal PI", String(overview.normalCount)], ["Retu PI", String(overview.returnCount)]],
        theme: "striped",
        styles: { font: "helvetica", fontSize: 8, cellPadding: 2.5 },
        headStyles: { fillColor: [7, 105, 72], textColor: 255 },
        margin: { left: margin, right: margin },
      });
      y = (pdf as any).lastAutoTable.finalY + 8;

      const chartDefinitions = [
        { title: "Monthly Sales Trend", selector: "sales-trend" },
        { title: "PI Distribution Chart", selector: "pi-distribution" },
        { title: "Branch-wise Sales", selector: "branch-sales" },
        { title: "Manufacturer-wise Sales", selector: "manufacturer-sales" },
        { title: "Product Classification", selector: "classification-sales" },
        { title: "Product Type", selector: "product-type-sales" },
        { title: "Salesperson-wise Sales", selector: "salesperson-sales" },
        { title: "Top Products", selector: "top-products-sales" },
      ];

      for (const chart of chartDefinitions) {
        const element = document.querySelector(`[data-pdf-chart="${chart.selector}"]`) as HTMLElement | null;
        if (!element || !element.querySelector("svg")) continue;

        // Capture Recharts as a high-resolution image. This avoids svg2pdf clipping,
        // gradient and pie-sector rendering problems in the exported PDF.
        const canvas = await html2canvas(element, {
          backgroundColor: "#ffffff",
          scale: 2,
          useCORS: true,
          logging: false,
           onclone: (clonedDocument) => {
             // html2canvas cannot parse the lab() values produced by the
             // browser for the app's oklch-based Tailwind theme variables.
             // Resolve unsupported computed colors to ordinary sRGB values
             // only in the cloned export document; the live UI is unchanged.
             const clonedChart = clonedDocument.querySelector(
               `[data-pdf-chart="${chart.selector}"]`,
             );
             if (!clonedChart) return;

             const colorProperties = [
               "color",
               "backgroundColor",
               "borderTopColor",
               "borderRightColor",
               "borderBottomColor",
               "borderLeftColor",
               "fill",
               "stroke",
               "outlineColor",
             ] as const;

             for (const node of [clonedChart, ...Array.from(clonedChart.querySelectorAll("*"))]) {
               const styles = clonedDocument.defaultView?.getComputedStyle(node);
               if (!styles) continue;

               for (const property of colorProperties) {
                 const value = styles[property];
                 if (!/(?:lab|oklab|oklch)\(/i.test(value)) continue;
                 const fallback = property === "backgroundColor" ? "#ffffff" : "#334155";
                 (node as HTMLElement).style[property] = fallback;
               }
             }
           },
        });
        const imageData = canvas.toDataURL("image/png", 1);
        const imageHeight = Math.min(66, contentWidth * (canvas.height / canvas.width));
        const blockHeight = 6 + imageHeight + 8;
        if (y + blockHeight > pageHeight - footerReserve) y = newContentPage();

        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(11);
        pdf.setTextColor(20, 45, 35);
        pdf.text(chart.title, margin, y);
        y += 4;
        pdf.addImage(imageData, "PNG", margin, y, contentWidth, imageHeight, undefined, "FAST");
        y += imageHeight + 8;
      }

      const filenameDate = new Date().toISOString().slice(0, 10);
      pdf.save(`Factory-Company-LLP-Sales-Overview-${filenameDate}.pdf`);
    } catch (exportError) {
      console.error("Sales overview PDF export failed:", exportError);
      const errorMessage = exportError instanceof Error
        ? exportError.message
        : String(exportError);
      setError(`PDF export failed: ${errorMessage}`);
    } finally {
      setIsExportingOverviewPdf(false);
    }
  };

  const formatDate = (date: string) => {
    if (!date) return "ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).toUpperCase();
  };

  const formatMonth = (month: string) => {
    const [year, monthNumber] = month.split("-").map(Number);
    if (!year || !monthNumber) return month;
    return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    }).toUpperCase();
  };

  return (
<div className="w-full min-w-0 space-y-5 bg-transparent p-0 text-white">
      {/* Page heading */}
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
            Product Sales Invoice
          </h1>
        </div>

        <div className="flex flex-wrap gap-3">
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20">
            <Upload size={17} />
            {isImporting ? importProgress || "Importing..." : "Import Excel"}
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              disabled={isImporting}
              onChange={(event) => {
                handleImport(event.target.files?.[0]);
                event.currentTarget.value = "";
              }}
            />
          </label>

          <button
            type="button"
            onClick={downloadSampleExcel}
            className="flex items-center gap-2 rounded-xl border border-sky-400/25 bg-sky-400/10 px-4 py-2.5 text-sm font-medium text-sky-200 transition hover:border-sky-300/40 hover:bg-sky-400/20"
            title="Download the Excel format used by Product Sales Invoice import"
          >
            <FileSpreadsheet size={17} />
            Sample Format
          </button>

          <button
            onClick={() => setOverviewOpen(true)}
            className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm font-medium text-emerald-300 transition hover:bg-emerald-500/20"
          >
            <BarChart3 size={17} />
            Overview
          </button>

          <div className="relative w-full md:w-80">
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
          <button
            onClick={() => setAdvancedFiltersOpen(true)}
            aria-label="Open filters"
            title="Filters"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-400/10 text-sky-300 transition hover:bg-sky-400/20"
          >
            <Filter size={17} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}

      {pendingImport && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setPendingImport(null)}>
          <div className="w-full max-w-lg rounded-2xl border border-amber-400/25 bg-[#101c18] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-amber-300">Duplicate invoices found</p>
                <h2 className="mt-2 text-xl font-semibold text-white">Replace matching product sales?</h2>
              </div>
              <button type="button" onClick={() => setPendingImport(null)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close confirmation"><X size={18} /></button>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-500">New rows</p><p className="mt-2 text-2xl font-semibold text-emerald-300">{pendingImport.rows.length.toLocaleString()}</p></div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Rows to replace</p><p className="mt-2 text-2xl font-semibold text-amber-300">{pendingImport.replacingCount.toLocaleString()}</p></div>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-300">Existing records will stay untouched except for the {pendingImport.duplicateInvoiceNumbers.length.toLocaleString()} matching invoice{pendingImport.duplicateInvoiceNumbers.length === 1 ? "" : "s"}. New invoices will be appended.</p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setPendingImport(null)} className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10">Cancel</button>
              <button type="button" onClick={() => { const next = pendingImport; setIsImporting(true); setImportProgress("Replacing matching invoices..."); void commitImport(next.rows, next.duplicateInvoiceNumbers).catch((err) => setError(err instanceof Error ? err.message : "Unable to replace matching invoices.")).finally(() => setIsImporting(false)); }} className="rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-[#17120a] hover:bg-amber-300">Replace and import</button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Total invoices</p><p className="mt-2 text-2xl font-semibold text-white">{invoiceOverview.invoiceCount.toLocaleString()}</p></div>
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Total customers</p><p className="mt-2 text-2xl font-semibold text-sky-300">{invoiceOverview.customerCount.toLocaleString()}</p></div>
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Total net amount</p><p className="mt-2 text-2xl font-semibold text-emerald-300">{amount(invoiceOverview.netAmount)}</p></div>
      </div>

      {/* Filters and invoice table */}
      <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] shadow-xl shadow-black/10 backdrop-blur-xl">
        {/* Filter controls */}
        <div className="grid grid-cols-1 gap-3 border-b border-white/[0.07] p-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[repeat(5,minmax(0,1fr))_auto_auto]">
          <SearchableFilter options={branches} value={branchSelections} placeholder="Branch" onChange={(value) => { setBranchSelections(value); setBranch(value.length === 1 ? value[0] : "all"); setPage(1); }} />
          <SearchableFilter options={manufacturers} value={manufacturerSelections} placeholder="Manufacturer" onChange={(value) => { setManufacturerSelections(value); setManufacturer(value.length === 1 ? value[0] : "all"); setPage(1); }} />
          <SearchableFilter options={classifications} value={classificationSelections} placeholder="Classification" onChange={(value) => { setClassificationSelections(value); setClassification(value.length === 1 ? value[0] : "all"); setPage(1); }} />
          <SearchableFilter options={productTypes} value={productTypeSelections} placeholder="Product Type" onChange={(value) => { setProductTypeSelections(value); setPage(1); }} />

          <select
            value={piFilter}
            onChange={(event) => {
              setPiFilter(
                event.target.value as "all" | "normal" | "return"
              );
              setPage(1);
            }}
            className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-emerald-500/50"
          >
            <option value="all">All PI</option>
            <option value="normal">PI</option>
            <option value="return">Retu PI</option>
          </select>

          <button
            onClick={resetFilters}
            aria-label="Reset filters"
            title="Reset filters"
            className="flex aspect-square h-10 w-10 items-center justify-center rounded-xl border border-amber-400/25 bg-amber-400/10 p-0 text-amber-300 transition hover:bg-amber-400/20"
          >
            <RefreshCw size={15} />
          </button>

          <button
            onClick={() => setDateFilterOpen(true)}
            aria-label="Date filter"
            title="Date filter"
            className={`flex aspect-square h-10 w-10 items-center justify-center rounded-xl border p-0 transition ${fromDate || toDate ? "border-sky-400/40 bg-sky-400/20 text-sky-200" : "border-sky-400/25 bg-sky-400/10 text-sky-300 hover:bg-sky-400/20"}`}
          >
            <CalendarDays size={16} />
          </button>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] table-fixed text-left text-sm">
            <thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-4 font-medium">Date</th>
                <th className="px-5 py-4 font-medium">Sales invoice</th>
                <th className="px-5 py-4 font-medium">Customer</th>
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
                  className={`transition ${
                    /^retu\b/i.test(invoice.proforma)
                      ? "bg-orange-500/[0.08] hover:bg-orange-500/[0.14]"
                      : "hover:bg-emerald-500/[0.035]"
                  }`}
                >
                  <td className="whitespace-nowrap px-5 py-4 text-slate-400">
                    {formatDate(invoice.date)}
                  </td>

                  <td className="px-5 py-4">
                    <span className="font-semibold text-emerald-300">
                      {invoice.number}
                    </span>
                    <div className="mt-1 text-xs text-slate-500">
                      PI :{" "}
                      <span
                        className={
                          invoice.proforma?.trim() === "Retu"
                            ? "text-orange-400"
                            : undefined
                        }
                      >
                        {displayValue(invoice.proforma)}
                      </span>
                    </div>
                  </td>

                  <td className="max-w-[240px] px-5 py-4">
                    <div className="truncate font-medium text-slate-200">
                      <span dir="auto" title={invoice.customer || "Unspecified"} className="block truncate text-start">
                        {invoice.customer || "Unspecified"}
                      </span>
                    </div>
                  </td>

                  <td className="max-w-[190px] truncate px-5 py-4 text-slate-400">
                    {displayValue(invoice.salesperson)}
                  </td>

                  <td className="px-5 py-4 text-right tabular-nums text-slate-300">
                    {money(invoice.quantity)}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-right font-semibold tabular-nums text-white">
                    <CurrencyAmount value={invoice.net} />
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
                  <td colSpan={8} className="px-5 py-16 text-center">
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

{advancedFiltersOpen && (
  <div className="fixed inset-0 z-[80] flex justify-end bg-black/70 backdrop-blur-sm" onClick={() => setAdvancedFiltersOpen(false)}>
    <aside className="flex h-full w-full max-w-md flex-col border-l border-sky-400/20 bg-[#0b1712] shadow-2xl" onClick={(event) => event.stopPropagation()}>
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div><h2 className="mt-1 text-lg font-semibold text-white">Filter Product Sales</h2></div>
        <button onClick={() => setAdvancedFiltersOpen(false)} aria-label="Close filters" className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
        <div className="grid grid-cols-2 gap-3"><label className="block"><span className="mb-1.5 block text-xs text-slate-500">From date</span><input type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1); }} className="w-full rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-sky-400/50" /></label><label className="block"><span className="mb-1.5 block text-xs text-slate-500">To date</span><input type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1); }} className="w-full rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-sky-400/50" /></label></div>
        <SearchableFilter options={customers} value={customerSelections} placeholder="Customer" onChange={(value) => { setCustomerSelections(value); setPage(1); }} />
        <SearchableFilter options={classificationTypes} value={classificationTypeSelections} placeholder="Classification Type" onChange={(value) => { setClassificationTypeSelections(value); setPage(1); }} />
        <SearchableFilter options={branches} value={branchSelections} placeholder="Branch" onChange={(value) => { setBranchSelections(value); setBranch(value.length === 1 ? value[0] : "all"); setPage(1); }} />
        <SearchableFilter options={manufacturers} value={manufacturerSelections} placeholder="Manufacturer" onChange={(value) => { setManufacturerSelections(value); setManufacturer(value.length === 1 ? value[0] : "all"); setPage(1); }} />
        <SearchableFilter options={classifications} value={classificationSelections} placeholder="Classification" onChange={(value) => { setClassificationSelections(value); setClassification(value.length === 1 ? value[0] : "all"); setPage(1); }} />
        <SearchableFilter options={productTypes} value={productTypeSelections} placeholder="Product Type" onChange={(value) => { setProductTypeSelections(value); setPage(1); }} />
        <label className="block"><span className="mb-1.5 block text-xs text-slate-500">PI</span><select value={piFilter} onChange={(event) => { setPiFilter(event.target.value as "all" | "normal" | "return"); setPage(1); }} className="w-full rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-sky-400/50"><option value="all">All PI</option><option value="normal">PI</option><option value="return">Retu PI</option></select></label>
      </div>
      <div className="flex gap-2 border-t border-white/10 p-5"><button onClick={resetFilters} className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10">Reset filters</button><button onClick={() => setAdvancedFiltersOpen(false)} className="flex-1 rounded-xl bg-sky-400 px-4 py-2.5 text-sm font-medium text-[#07130d] hover:bg-sky-300">Apply filters</button></div>
    </aside>
  </div>
)}

{/* Sales Overview Modal */}
{overviewOpen && (
  <div
    className="fixed inset-0 z-[60] flex justify-end bg-[#020806]/80 backdrop-blur-md"
    onClick={() => setOverviewOpen(false)}
  >
    <div
      className="animate-[slideInRight_220ms_ease-out] flex h-full min-h-0 w-full flex-col overflow-hidden rounded-l-2xl border border-emerald-400/20 bg-[#09130f] shadow-2xl shadow-black/60 md:w-[80vw] md:max-w-[80vw]"
      onClick={(event) => event.stopPropagation()}
    >
      {/* Header */}
      <div className="relative z-30 flex shrink-0 items-start justify-between gap-4 border-b border-white/[0.08] bg-[#0b1712] px-5 py-4 shadow-lg shadow-black/20 sm:px-7 sm:py-5">
        <div className="flex min-w-0 items-start gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-semibold text-white sm:text-2xl">
              Sales Overview
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={exportOverviewPdf}
            disabled={!overview.invoiceCount || isExportingOverviewPdf}
            className="flex shrink-0 items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-sm font-medium text-emerald-200 transition hover:bg-emerald-400/20 disabled:cursor-not-allowed disabled:opacity-40 sm:px-4"
          >
            {isExportingOverviewPdf ? (
              <LoaderCircle className="animate-spin" size={16} />
            ) : (
              <Download size={16} />
            )}
            {isExportingOverviewPdf ? "Processing PDF..." : "Download PDF"}
          </button>
          <button
            onClick={() => setOverviewOpen(false)}
            aria-label="Close sales overview"
            className="rounded-xl border border-white/10 p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X size={19} />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 space-y-6 overflow-x-hidden overflow-y-scroll overscroll-contain bg-[#08110d] p-4 sm:p-6 lg:p-7">
      {/* Overview Date Range */}
      <div className="flex flex-col gap-5 rounded-2xl border border-emerald-400/15 bg-gradient-to-br from-emerald-400/[0.08] to-transparent p-4 sm:p-5 lg:gap-4">
        <div className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="flex flex-col gap-1.5">
            <select
              value={overviewPreset}
              onChange={(event) =>
                setOverviewPreset(
                  event.target.value as
                    | "all"
                    | "today"
                    | "week"
                    | "month"
                    | "year"
                    | "custom"
                )
              }
              className="min-w-0 w-full rounded-lg border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500/50"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="week">This Week</option>
              <option value="month">This Month</option>
              <option value="year">This Year</option>
              <option value="custom">Custom Range</option>
            </select>
          </div>

          {overviewPreset === "custom" && (
            <>
              <div className="flex flex-col gap-1.5">
                <input
                  type="date"
                  value={overviewFromDate}
                  max={overviewToDate || undefined}
                  onChange={(event) => setOverviewFromDate(event.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500/50"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <input
                  type="date"
                  value={overviewToDate}
                  min={overviewFromDate || undefined}
                  onChange={(event) => setOverviewToDate(event.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500/50"
                />
              </div>
            </>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 border-t border-white/[0.08] pt-4 md:grid-cols-3 xl:grid-cols-5">
          {[
            { key: "branch" as const, label: "Branch", value: overviewBranch, setValue: setOverviewBranch, options: branches },
            { key: "manufacturer" as const, label: "Manufacturer", value: overviewManufacturer, setValue: setOverviewManufacturer, options: manufacturers },
            { key: "classification" as const, label: "Product classification", value: overviewClassification, setValue: setOverviewClassification, options: classifications },
            { key: "productType" as const, label: "Product type", value: overviewProductType, setValue: setOverviewProductType, options: productTypes },
            { key: "salesperson" as const, label: "Salesperson", value: overviewSalesperson, setValue: setOverviewSalesperson, options: salespeople },
          ].map((filter) => (
            <label key={filter.label} className="flex min-w-0 flex-col gap-1.5">
              <select
                value={filter.value}
                onChange={(event) => filter.setValue(event.target.value)}
                className="min-w-0 w-full truncate rounded-lg border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-500/50"
              >
                <option value="all">All {filter.label}s ({countOverviewFilterValue(filter.key)})</option>
                {filter.options
                  .filter((option) => countOverviewFilterValue(filter.key, option) > 0 || filter.value === option)
                  .map((option) => <option key={option} value={option}>{option} ({countOverviewFilterValue(filter.key, option)})</option>)}
              </select>
            </label>
          ))}
        </div>
      </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            {
              label: "Total invoices",
              value: money(overview.invoiceCount),
              detail: `${money(overview.productCount)} product rows`,
            },
            {
              label: "Total quantity",
              value: money(overview.quantity),
              detail: "Units sold",
            },
            {
              label: "Net sales",
              value: <CurrencyAmount value={overview.net} />,
              detail: "After discount",
            },
            {
              label: "Customer count",
              value: money(overview.customerCount),
              detail: "Unique customers",
            },
          ].map((item) => (
            <div
              key={item.label}
               className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4 transition hover:border-emerald-400/20 hover:bg-white/[0.05]"
            >
              <p className="text-xs text-slate-500">{item.label}</p>
              <p className="mt-2 break-words text-lg font-semibold text-white sm:text-xl">
                {item.value}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {item.detail}
              </p>
            </div>
          ))}
        </div>

        {/* Sales trend and PI distribution */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 lg:col-span-2">
            <div className="mb-5">
              <h3 className="font-semibold text-white">Sales Trend</h3>
              <p className="mt-1 text-xs text-slate-500">
                Monthly net sales
              </p>
            </div>

            <div className="h-[280px]" data-pdf-chart="sales-trend">
              {overview.monthlySales.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={overview.monthlySales}>
                    <defs>
                      <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="month"
                      tickFormatter={formatMonth}
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                    />
                    <YAxis
                      stroke="#64748b"
                      tick={{ fill: "#94a3b8", fontSize: 11 }}
                      tickFormatter={(value) => amount(value)}
                    />
                    <Tooltip
                      formatter={(value) => amount(Number(value))}
                      contentStyle={{
                        background: "#102019",
                        border: "1px solid #ffffff20",
                        borderRadius: 12,
                        color: "#fff",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="amount"
                      name="Net sales"
                      stroke="#10b981"
                      strokeWidth={2.5}
                      fill="url(#salesGradient)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-500">
                  No sales data available
                </div>
              )}
            </div>
          </div>

          <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.025] p-4">
            <h3 className="font-semibold text-white">PI Distribution</h3>
            <p className="mt-1 text-xs text-slate-500">
              Normal PI vs Retu PI
            </p>

            <div className="h-[230px]" data-pdf-chart="pi-distribution">
              {overview.invoiceCount ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={overview.piTypes}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={4}
                    >
                      <Cell fill="#10b981" />
                      <Cell fill="#f59e0b" />
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: "#102019",
                        border: "1px solid #ffffff20",
                        borderRadius: 12,
                        color: "#fff",
                      }}
                    />
                    <Legend
                      verticalAlign="bottom"
                      formatter={(value) => (
                        <span className="text-xs text-slate-400">{value}</span>
                      )}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-slate-500">
                  No PI data available
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Branch and manufacturer */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {[
            {
              title: "Branch-wise Sales",
              subtitle: "Net sales by branch",
              data: overview.branches,
            },
            {
              title: "Manufacturer-wise Sales",
              subtitle: "Net sales by manufacturer",
              data: overview.manufacturers,
            },
          ].map((chart) => (
            <div
              key={chart.title}
              data-pdf-chart={chart.title === "Branch-wise Sales" ? "branch-sales" : "manufacturer-sales"}
              className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.025] p-4"
            >
              <h3 className="font-semibold text-white">{chart.title}</h3>
              <p className="mt-1 text-xs text-slate-500">{chart.subtitle}</p>

              <div className="mt-4 h-[280px]">
                {chart.data.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart.data} layout="vertical" margin={{ left: 12, right: 20 }}>
                      <CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" />
                      <XAxis
                        type="number"
                        stroke="#64748b"
                        tick={{ fill: "#94a3b8", fontSize: 10 }}
                        tickFormatter={(value) => amount(value)}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={110}
                        stroke="#64748b"
                        tick={{ fill: "#94a3b8", fontSize: 10 }}
                      />
                      <Tooltip
                        formatter={(value) => amount(Number(value))}
                        contentStyle={{
                          background: "#102019",
                          border: "1px solid #ffffff20",
                          borderRadius: 12,
                          color: "#fff",
                        }}
                      />
                      <Bar
                        dataKey="amount"
                        name="Net sales"
                        fill="#10b981"
                        radius={[0, 5, 5, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-500">
                    No data available
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Classification */}
            <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.025] p-4">
          <h3 className="font-semibold text-white">
            Product Classification
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            Net sales by product classification
          </p>

          <div className="mt-4 h-[420px]" data-pdf-chart="classification-sales">
            {overview.classifications.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overview.classifications}>
                  <CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="name"
                    stroke="#64748b"
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                  />
                  <YAxis
                    stroke="#64748b"
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                    tickFormatter={(value) => amount(value)}
                  />
                  <Tooltip
                    formatter={(value) => amount(Number(value))}
                    contentStyle={{
                      background: "#102019",
                      border: "1px solid #ffffff20",
                      borderRadius: 12,
                      color: "#fff",
                    }}
                  />
                  <Bar
                    dataKey="amount"
                    name="Net sales"
                    fill="#34d399"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                No classification data available
              </div>
            )}
          </div>
        </div>
      {/* Additional overview charts stay inside the modal scroll area. */}
      {overviewOpen && (
        <div className="static grid grid-cols-1 gap-5 xl:grid-cols-2">
          {[
            { title: "Product Type", subtitle: "Net sales by product type", data: overview.productTypes, selector: "product-type-sales" },
            { title: "Salesperson-wise Sales", subtitle: "Net sales by salesperson", data: overview.salespeople, selector: "salesperson-sales" },
            { title: "Top Products", subtitle: "Top 15 products by net sales", data: overview.products, selector: "top-products-sales" },
          ].map((chart) => (
            <div
              key={chart.selector}
              className={`static min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.025] p-4 ${chart.selector === "top-products-sales" ? "xl:col-span-2" : ""}`}
            >
              <h3 className="font-semibold text-white">{chart.title}</h3>
              <p className="mt-1 text-xs text-slate-500">{chart.subtitle}</p>
              <div
                className={`static mt-4 ${chart.selector === "top-products-sales" ? "h-[560px]" : "h-[420px]"}`}
                data-pdf-chart={chart.selector}
              >
                {chart.data.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart.data.slice(0, 15)} layout="vertical" margin={{ left: 18, right: 24 }}>
                      <CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" />
                      <XAxis type="number" stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value) => amount(value)} />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={190}
                        stroke="#64748b"
                        tick={{ fill: "#94a3b8", fontSize: 9 }}
                        tickFormatter={(value) => {
                          const label = String(value);
                          return label.length > 28 ? `${label.slice(0, 26)}…` : label;
                        }}
                      />
                      <Tooltip formatter={(value) => amount(Number(value))} contentStyle={{ background: "#102019", border: "1px solid #ffffff20", borderRadius: 12, color: "#fff" }} />
                      <Bar dataKey="amount" name="Net sales" fill="#34d399" radius={[0, 5, 5, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-500">No data available</div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  </div>
  </div>
)}

      {/* Date filter drawer */}
      {dateFilterOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-sm"
          onClick={() => setDateFilterOpen(false)}
        >
          <aside
            className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0b1511] p-6 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-5">
              <div>
                <p className="text-xs uppercase tracking-widest text-emerald-400">
                  Date filter
                </p>
                <h2 className="mt-2 text-xl font-semibold">Select date range</h2>
              </div>
              <button
                onClick={() => setDateFilterOpen(false)}
                className="rounded-lg border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X size={19} />
              </button>
            </div>

            <div className="space-y-5 pt-6">
              <div className="flex flex-col gap-2">
                <label className="text-sm text-slate-400">From date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(event) => {
                    setFromDate(event.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-white/10 bg-[#101c18] px-3 py-3 text-sm text-slate-300 outline-none focus:border-emerald-500/50"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-sm text-slate-400">To date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(event) => {
                    setToDate(event.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-xl border border-white/10 bg-[#101c18] px-3 py-3 text-sm text-slate-300 outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>

            <div className="mt-auto flex gap-3 border-t border-white/10 pt-5">
              <button
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                  setPage(1);
                }}
                className="flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-slate-300 hover:bg-white/10"
              >
                Clear dates
              </button>
              <button
                onClick={() => setDateFilterOpen(false)}
                className="flex-1 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-[#06150E] hover:bg-emerald-400"
              >
                Apply
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Invoice details modal */}
      {selectedInvoice && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
          onClick={() => setSelectedInvoice(null)}
        >
          <div
            className="flex h-full w-full md:w-[90vw] md:max-w-[90vw] flex-col border-l border-white/10 bg-[#0b1511] shadow-2xl"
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
                  ["PI", selectedInvoice.proforma || "ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â"],
                  ["Branch", selectedInvoice.branch || "ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â"],
                  ["Manufacturer", selectedInvoice.manufacturer || "ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â"],
                  ["Salesperson", selectedInvoice.salesperson || "ÃƒÆ’Ã†â€™Ãƒâ€ Ã¢â‚¬â„¢ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€¦Ã‚Â¡ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã¢â‚¬Å¡Ãƒâ€šÃ‚Â"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-4"
                  >
                    <p className="text-xs text-slate-500">{label}</p>
                    <p
                      className={`mt-2 break-words text-sm font-medium ${
                        label === "PI" && /^retu\b/i.test(String(value))
                          ? "text-orange-400"
                          : "text-slate-200"
                      }`}
                    >
                      {value}
                    </p>
                  </div>
                ))}

                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-4">
                  <p className="text-xs text-slate-500">Customer</p>
                  <p className="mt-2 break-words text-sm font-semibold text-white">
                    {selectedInvoice.customer || "Ã¢â‚¬â€"}
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    Code: {selectedInvoice.customerCode || "Ã¢â‚¬â€"}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                <table className="w-full min-w-[800px] text-left text-sm">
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
                    {groupInvoiceProducts(selectedInvoice.products).map((product, index) => (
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
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-lg border border-emerald-500/20 bg-emerald-500/[0.08] px-2.5 py-1 text-xs text-emerald-300">
                            {product["PRODUCT CLASSIFICATION"] || "ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â€šÂ¬Ã…Â¡Ãƒâ€šÃ‚Â¬ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {money(product.QTY)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <CurrencyAmount value={product.Rate} />
                        </td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          <CurrencyAmount value={product["NET AMOUNT"]} />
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
                      <CurrencyAmount value={Number(value)} />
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











