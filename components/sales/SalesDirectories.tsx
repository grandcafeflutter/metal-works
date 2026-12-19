"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, Download, MoreVertical, Package, Users, Search, RefreshCw, X, Upload } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import * as XLSX from "xlsx";
import ProductDetailsDrawerV2 from "./ProductDetailsDrawer";

type SalesRow = {
  DATE: string;
  "SALES INVOICE": string;
  "CUSTOMER CODE": string;
  CUSTOMER: string;
  BRANCH: string;
  SALESPERSON: string;
  "PRODUCT CODE": string;
  PRODUCT: string;
  QTY: number;
  "PRODUCT TYPE": string;
  "PRODUCT CLASSIFICATION": string;
  MANUFACTURER: string;
  "ADV AMOUNT": number;
  "NET AMOUNT": number;
};

type ProductRecord = {
  product_code: string;
  product_id: string;
  product_name: string | null;
  category: string | null;
  category_type: string | null;
  product_classification: string | null;
  classification_type: string | null;
  product_type: string | null;
  model_part_number: string | null;
  manufacturer: string | null;
  description: string | null;
  unit_price: number | null;
  installation_price: number | null;
  classification: string | null;
  updated_at?: string;
};

type ProductFilters = {
  category: string[];
  productClassification: string[];
  classificationType: string[];
  productType: string[];
  manufacturer: string[];
};

const emptyProductFilters = (): ProductFilters => ({ category: [], productClassification: [], classificationType: [], productType: [], manufacturer: [] });

const money = (value: number) => `SAR ${new Intl.NumberFormat("en-AE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value || 0)}`;

const formatMonth = (month: string) => {
  const [year, monthNumber] = month.split("-").map(Number);
  if (!year || !monthNumber) return month;
  return new Date(year, monthNumber - 1, 1).toLocaleDateString("en-US", { month: "short", year: "numeric" }).toUpperCase();
};

function useSalesRows() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [rows, setRows] = useState<SalesRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = async () => {
    setLoading(true);
    const { data, error: loadError } = await supabase.from("sales_invoice_rows").select("row_data").order("created_at", { ascending: true });
    if (loadError) {
      setError(loadError.message);
      setRows([]);
    } else {
      setError("");
      setRows((data ?? []).map((record) => { const raw = record.row_data as Record<string, unknown>; return { ...raw, SALESPERSON: raw.SALESPERSON ?? raw["SALES PERSON"] ?? raw.Salesperson ?? raw["Sales Person"] ?? "" } as SalesRow; }).filter((row) => row?.["SALES INVOICE"]));
    }
    setLoading(false);
  };

  useEffect(() => { void reload(); }, []);
  return { rows, loading, error, reload };
}

export function Orders() {
  return <DirectoryShell title="Orders" subtitle="Order management will be available soon." search="" setSearch={() => {}} loading={false} reload={async () => {}} error="" icon={<ClipboardList size={18} />} showDirectoryHeader={false}>
    <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.025] px-6 text-center">
      <div className="mb-5 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-5 text-emerald-300">
        <ClipboardList size={38} strokeWidth={1.7} />
      </div>
      <p className="text-xs uppercase tracking-[0.2em] text-emerald-400">Coming soon</p>
      <h2 className="mt-3 text-2xl font-semibold text-white">Orders</h2>
      <p className="mt-2 max-w-md text-sm leading-6 text-slate-500">Order management, tracking, and pipeline tools are currently being prepared.</p>
    </div>
  </DirectoryShell>;
}

export function Products() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [catalogue, setCatalogue] = useState<ProductRecord[]>([]);
  const [salesCounts, setSalesCounts] = useState<Record<string, number>>({});
  const [productOverview, setProductOverview] = useState({ total: 0, zeroOrders: 0, withOrders: 0 });
  const [selectedCategoryType, setSelectedCategoryType] = useState<string | null>(null);
  const [filters, setFilters] = useState<ProductFilters>(emptyProductFilters());
  const [filterOptions, setFilterOptions] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [uploadSummary, setUploadSummary] = useState<{ rejectedCodes: string[]; successfulCount: number } | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<(ProductRecord & { salesCount: number }) | null>(null);
  const [openProductMenu, setOpenProductMenu] = useState<string | null>(null);
  const [productToDelete, setProductToDelete] = useState<(ProductRecord & { salesCount: number }) | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [search, setSearch] = useState("");
  const applyOverview = (overview: { total_products: number; products_with_orders: number; products_without_orders: number } | undefined) => {
    setProductOverview({ total: Number(overview?.total_products || 0), withOrders: Number(overview?.products_with_orders || 0), zeroOrders: Number(overview?.products_without_orders || 0) });
  };
  const loadFilteredOverview = async (category: string | null, filterValues: ProductFilters) => {
    const createCountQuery = (salesCondition?: "withOrders" | "zeroOrders") => {
      let query = supabase.from("product_catalogue_with_sales").select("product_code", { count: "exact", head: true });
      if (category) query = query.eq("category_type", category);
      if (filterValues.category.length) query = query.in("category", filterValues.category);
      if (filterValues.productClassification.length) query = query.in("product_classification", filterValues.productClassification);
      if (filterValues.classificationType.length) query = query.in("classification_type", filterValues.classificationType);
      if (filterValues.productType.length) query = query.in("product_type", filterValues.productType);
      if (filterValues.manufacturer.length) query = query.in("manufacturer", filterValues.manufacturer);
      if (salesCondition === "withOrders") query = query.gt("sales_count", 0);
      if (salesCondition === "zeroOrders") query = query.eq("sales_count", 0);
      return query;
    };
    const [totalResult, withOrdersResult, zeroOrdersResult] = await Promise.all([
      createCountQuery(),
      createCountQuery("withOrders"),
      createCountQuery("zeroOrders"),
    ]);
    const failed = totalResult.error || withOrdersResult.error || zeroOrdersResult.error;
    if (failed) throw failed;
    setProductOverview({ total: totalResult.count || 0, withOrders: withOrdersResult.count || 0, zeroOrders: zeroOrdersResult.count || 0 });
  };
  const loadProductPage = async (offset: number, append = false, categoryOverride?: string | null, filtersOverride = filters) => {
    if (append) setLoadingMore(true); else setLoading(true);
    let query = supabase
      .from("product_catalogue_with_sales")
      .select("*")
      .order("sales_count", { ascending: false })
      .order("product_code", { ascending: true });
    const category = categoryOverride ?? selectedCategoryType;
    if (category) query = query.eq("category_type", category);
    if (filtersOverride.category.length) query = query.in("category", filtersOverride.category);
    if (filtersOverride.productClassification.length) query = query.in("product_classification", filtersOverride.productClassification);
    if (filtersOverride.classificationType.length) query = query.in("classification_type", filtersOverride.classificationType);
    if (filtersOverride.productType.length) query = query.in("product_type", filtersOverride.productType);
    if (filtersOverride.manufacturer.length) query = query.in("manufacturer", filtersOverride.manufacturer);
    const { data, error: pageError } = await query.range(offset, offset + 99);
    if (pageError) throw pageError;
    const page = (data ?? []) as ProductRecord[];
    setCatalogue((current) => append ? [...current, ...page] : page);
    setHasMore(page.length === 100);
    if (append) setLoadingMore(false); else setLoading(false);
  };
  const loadFilterOptions = async (category: string) => {
    const { data, error: optionsError } = await supabase.rpc("get_product_filter_options", { p_category_type: category });
    if (optionsError) throw optionsError;
    const grouped: Record<string, string[]> = {};
    ((data ?? []) as Array<{ filter_name: string; filter_value: string }>).forEach((item) => {
      const optionKey = ({
        product_classification: "productClassification",
        classification_type: "classificationType",
        product_type: "productType",
      } as Record<string, string>)[item.filter_name] || item.filter_name;
      grouped[optionKey] = [...(grouped[optionKey] || []), item.filter_value];
    });
    setFilterOptions(grouped);
  };
  const reload = async () => {
    setLoading(true);
    setCatalogue([]);
    setHasMore(false);
    const overviewRequest = selectedCategoryType
      ? supabase.rpc("get_product_overview_by_category", { p_category_type: selectedCategoryType })
      : supabase.rpc("get_product_overview");
    const [{ data: overviewData, error: overviewError }, { data: countData, error: countError }] = await Promise.all([
      overviewRequest,
      supabase.rpc("get_product_sales_counts"),
    ]);
    if (overviewError || countError) {
      setError((overviewError || countError)?.message || "Unable to load product overview.");
      setCatalogue([]);
    } else {
      const overview = overviewData?.[0] as { total_products: number; products_with_orders: number; products_without_orders: number } | undefined;
      setError("");
      applyOverview(overview);
      const salesCountRows = (countData ?? []) as Array<{ product_code: string; sales_count: number }>;
      setSalesCounts(Object.fromEntries(salesCountRows.map((item) => [item.product_code, Number(item.sales_count)])));
    }
    if (selectedCategoryType && !overviewError && !countError) {
      try { await loadProductPage(0, false, selectedCategoryType); } catch (pageError) { setError(pageError instanceof Error ? pageError.message : "Unable to load products."); }
    }
    setLoading(false);
  };
  useEffect(() => { void reload(); }, []);
  const openCategory = async (category: string) => {
    setSelectedCategoryType(category);
    setSearch("");
    const emptyFilters = emptyProductFilters();
    setFilters(emptyFilters);
    setLoading(true);
    try {
      const [{ data: overviewData, error: overviewError }] = await Promise.all([
        supabase.rpc("get_product_overview_by_category", { p_category_type: category }),
        loadProductPage(0, false, category, emptyFilters),
      ]);
      if (overviewError) throw overviewError;
      applyOverview((overviewData?.[0] ?? undefined) as { total_products: number; products_with_orders: number; products_without_orders: number } | undefined);
      await loadFilterOptions(category);
      setError("");
    } catch (pageError) { setError(pageError instanceof Error ? pageError.message : "Unable to load products."); }
    setLoading(false);
  };
  const changeFilter = async (name: keyof ProductFilters, value: string[]) => {
    const nextFilters = { ...filters, [name]: value };
    setFilters(nextFilters);
    try {
      await Promise.all([
        loadProductPage(0, false, selectedCategoryType, nextFilters),
        loadFilteredOverview(selectedCategoryType, nextFilters),
      ]);
    } catch (filterError) { setError(filterError instanceof Error ? filterError.message : "Unable to filter products."); }
  };
  const updateSelectedProduct = (field: keyof ProductRecord, value: string | number | null) => {
    setSelectedProduct((current) => current ? { ...current, [field]: value } : current);
  };
  const saveSelectedProduct = async () => {
    if (!selectedProduct) return;
    setSavingProduct(true);
    const { salesCount: _salesCount, product_code, product_id, updated_at: _updatedAt, ...changes } = selectedProduct;
    const { error: saveError } = await supabase.from("products").update(changes).eq("product_code", product_code);
    if (saveError) setError(saveError.message);
    else { setEditingProduct(false); await reload(); }
    setSavingProduct(false);
  };
  const deleteProduct = async () => {
    if (!productToDelete) return;
    setDeletingProduct(true); setError("");
    const { error: deleteError } = await supabase.from("products").delete().eq("product_code", productToDelete.product_code);
    if (deleteError) setError(deleteError.message);
    else { setProductToDelete(null); setOpenProductMenu(null); await reload(); }
    setDeletingProduct(false);
  };
  const products = useMemo(() => catalogue
    .map((product) => ({ ...product, salesCount: salesCounts[product.product_code] || salesCounts[product.product_code.trim().toUpperCase()] || 0 }))
    .sort((a, b) => b.salesCount - a.salesCount || a.product_code.localeCompare(b.product_code)), [catalogue, salesCounts]);
  const filtered = products.filter((product) => `${product.product_code} ${product.product_name || ""} ${product.product_type || ""} ${product.product_classification || ""} ${product.manufacturer || ""}`.toLowerCase().includes(search.toLowerCase().trim()));

  const exportProducts = async () => {
    if (!selectedCategoryType || exporting) return;
    setExporting(true); setError("");
    try {
      const allProducts: ProductRecord[] = [];
      for (let offset = 0; ; offset += 1000) {
        let query = supabase.from("product_catalogue_with_sales").select("*").eq("category_type", selectedCategoryType).order("sales_count", { ascending: false }).order("product_code", { ascending: true }).range(offset, offset + 999);
        if (filters.category.length) query = query.in("category", filters.category);
        if (filters.productClassification.length) query = query.in("product_classification", filters.productClassification);
        if (filters.classificationType.length) query = query.in("classification_type", filters.classificationType);
        if (filters.productType.length) query = query.in("product_type", filters.productType);
        if (filters.manufacturer.length) query = query.in("manufacturer", filters.manufacturer);
        const { data, error: exportError } = await query;
        if (exportError) throw exportError;
        const page = (data ?? []) as ProductRecord[];
        allProducts.push(...page);
        if (page.length < 1000) break;
      }
      const exportRows = allProducts.map((product) => ({
        "Product ID": product.product_id || "",
        "Product Code": product.product_code || "",
        "Product Name": product.product_name || "",
        "Category": product.category || "",
        "Category Type": product.category_type || "",
        "Product Classification": product.product_classification || "",
        "Classification Type": product.classification_type || "",
        "Product Type": product.product_type || "",
        "Model / Part Number": product.model_part_number || "",
        "Manufacturer": product.manufacturer || "",
        "Description": product.description || "",
        "Unit Price": product.unit_price ?? "",
        "Installation Price": product.installation_price ?? "",
        "Classification": product.classification || "",
        "Sales Count": salesCounts[product.product_code] || salesCounts[product.product_code.trim().toUpperCase()] || 0,
        "Updated At": product.updated_at || "",
      }));
      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.json_to_sheet(exportRows);
      worksheet["!cols"] = [{ wch: 18 }, { wch: 18 }, { wch: 34 }, { wch: 18 }, { wch: 18 }, { wch: 28 }, { wch: 24 }, { wch: 20 }, { wch: 24 }, { wch: 24 }, { wch: 42 }, { wch: 14 }, { wch: 20 }, { wch: 24 }, { wch: 14 }, { wch: 24 }];
      XLSX.utils.book_append_sheet(workbook, worksheet, selectedCategoryType.slice(0, 31));
      XLSX.writeFile(workbook, `FactoryOS-${selectedCategoryType.replace(/\s+/g, "-")}-Products-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (exportError) { setError(exportError instanceof Error ? exportError.message : "Unable to export products."); }
    setExporting(false);
  };

  const uploadProducts = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true); setError("");
    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[workbook.SheetNames[0]], { defval: "" });
      const parsedProducts = raw.map((row) => ({
        product_code: String(row["PRODUCT CODE"] || row.product_code || "").trim(),
        product_name: String(row["PRODUCT NAME"] || row.PRODUCT || row.product_name || "").trim(),
        category: String(row.CATEGORY || row.category || "").trim() || null,
        category_type: String(row["Category Type"] || row["CATEGORY TYPE"] || row.category_type || "").trim() || null,
        product_classification: String(row["PRODUCT CLASSIFICATION"] || row.product_classification || "").trim() || null,
        classification_type: String(row["CLASSIFICATION TYPE"] || row.classification_type || "").trim() || null,
        product_type: String(row["PRODUCT TYPE"] || row.product_type || "").trim(),
        model_part_number: String(row["MODEL / PART NUMBER"] || row["MODEL/PART NUMBER"] || row.model_part_number || "").trim() || null,
        manufacturer: String(row.MANUFACTURER || row.manufacturer || "").trim(),
        description: String(row.DESCRIPTION || row.description || "").trim() || null,
        unit_price: Number(row.Rate || row["UNIT PRICE"] || row.unit_price) || null,
        installation_price: Number(row["INSTALLATION PRICE (SAR)"] || row["INSTALLATION PRICE"] || row.installation_price) || null,
        classification: String(row["PRODUCT CLASSIFICATION"] || row.product_classification || "").trim(),
      })).filter((product) => product.product_code);
      if (!parsedProducts.length) throw new Error("No products found. Include a PRODUCT CODE column in the Excel file.");

      // Keep the last row for duplicate codes in the uploaded file. Upsert replaces
      // any existing record with the same product code, preserving its sales links.
      const productsByCode = new Map<string, (typeof parsedProducts)[number]>();
      parsedProducts.forEach((product) => productsByCode.set(product.product_code, product));
      const productsToUpload = Array.from(productsByCode.values());

      const batchSize = 500;
      for (let index = 0; index < productsToUpload.length; index += batchSize) {
        const batch = productsToUpload.slice(index, index + batchSize);
        const { error: uploadError } = await supabase
          .from("products")
          .upsert(batch, { onConflict: "product_code" });
        if (uploadError) throw uploadError;
      }
      setUploadSummary({ rejectedCodes: [], successfulCount: productsToUpload.length });
      await reload();
    } catch (uploadError) { setError(uploadError instanceof Error ? uploadError.message : "Unable to upload products."); }
    setUploading(false);
  };

  if (!selectedCategoryType) return <DirectoryShell title="Products" subtitle="Choose a category type to view its product catalogue." search={search} setSearch={setSearch} loading={loading} reload={reload} error={error} icon={<Package size={18} />} showDirectoryHeader={false} extraControls={<label className={`flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-400 px-3 py-2.5 text-sm font-medium text-[#07130d] transition hover:bg-emerald-300 ${uploading ? "pointer-events-none opacity-60" : ""}`}><Upload size={16} />{uploading ? "Uploading..." : "Upload Excel"}<input type="file" accept=".xlsx,.xls" className="hidden" onChange={(event) => void uploadProducts(event)} /></label>}><div className="grid grid-cols-1 gap-5 md:grid-cols-2"><button onClick={() => void openCategory("Products")} className="group rounded-2xl border border-white/[0.08] bg-white/[0.025] p-7 text-left transition hover:border-emerald-400/40 hover:bg-emerald-400/[0.08]"><div className="mb-5 inline-flex rounded-2xl bg-emerald-500/10 p-4 text-emerald-400"><Package size={28} /></div><h3 className="text-xl font-semibold text-white">Products</h3><p className="mt-2 text-sm text-slate-500">View products and their sales order counts.</p><span className="mt-6 inline-block text-sm font-medium text-emerald-300 group-hover:text-emerald-200">Open Products →</span></button><button onClick={() => void openCategory("Spare Parts")} className="group rounded-2xl border border-white/[0.08] bg-white/[0.025] p-7 text-left transition hover:border-emerald-400/40 hover:bg-emerald-400/[0.08]"><div className="mb-5 inline-flex rounded-2xl bg-amber-500/10 p-4 text-amber-300"><Package size={28} /></div><h3 className="text-xl font-semibold text-white">Spare Parts</h3><p className="mt-2 text-sm text-slate-500">View spare parts and their sales order counts.</p><span className="mt-6 inline-block text-sm font-medium text-emerald-300 group-hover:text-emerald-200">Open Spare Parts →</span></button></div></DirectoryShell>;

  return <DirectoryShell title={selectedCategoryType} subtitle="" search={search} setSearch={setSearch} loading={loading} reload={reload} error={error} icon={<Package size={18} />} showDirectoryHeader={false} extraControls={<><button onClick={() => { setSelectedCategoryType(null); setCatalogue([]); setSearch(""); setFilters(emptyProductFilters()); }} className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-slate-300 hover:bg-white/10">← Categories</button><button onClick={() => void openCategory(selectedCategoryType === "Products" ? "Spare Parts" : "Products")} className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 px-3 py-2.5 text-sm text-emerald-300 hover:bg-emerald-400/20">Switch to {selectedCategoryType === "Products" ? "Spare Parts" : "Products"}</button><button onClick={() => void exportProducts()} disabled={exporting || loading} className="flex items-center gap-2 rounded-xl border border-sky-400/25 bg-sky-400/10 px-3 py-2.5 text-sm font-medium text-sky-200 transition hover:bg-sky-400/20 disabled:cursor-wait disabled:opacity-60"><Download size={16} />{exporting ? "Exporting..." : "Export Excel"}</button><label className={`flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-400 px-3 py-2.5 text-sm font-medium text-[#07130d] transition hover:bg-emerald-300 ${uploading ? "pointer-events-none opacity-60" : ""}`}><Upload size={16} />{uploading ? "Uploading..." : "Upload Excel"}<input type="file" accept=".xlsx,.xls" className="hidden" onChange={(event) => void uploadProducts(event)} /></label></>}><div className="grid grid-cols-1 gap-3 md:grid-cols-3"><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Total products</p><p className="mt-2 text-2xl font-semibold text-white">{productOverview.total}</p></div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Products with zero orders</p><p className="mt-2 text-2xl font-semibold text-amber-300">{productOverview.zeroOrders}</p></div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-5"><p className="text-xs text-slate-500">Products with orders</p><p className="mt-2 text-2xl font-semibold text-emerald-300">{productOverview.withOrders}</p></div></div><div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">{([["category", "Category"], ["productClassification", "Classification"], ["classificationType", "Classification Type"], ["productType", "Product Type"], ["manufacturer", "Manufacturer"]] as Array<[keyof typeof filters, string]>).map(([name, label]) => <SearchableFilter key={name} value={filters[name]} options={filterOptions[name] || []} placeholder={label} onChange={(value) => void changeFilter(name, value)} />)}</div><DataTable headers={["Product", "Type", "Classification", "CLASS TYPE", "Code", "Manufacturer", "Sales Count", "Action"]} loading={loading} empty={!filtered.length} colSpan={8}>{filtered.map((product) => <tr key={product.product_code} onClick={() => { setSelectedProduct(product); setEditingProduct(false); }} className="cursor-pointer transition hover:bg-emerald-500/[0.04]"><td className="px-5 py-4 font-medium text-slate-200">{product.product_name || "-"}</td><td className="px-5 py-4 text-slate-400">{product.product_type || "-"}</td><td className="px-5 py-4 text-slate-400">{product.product_classification || "-"}</td><td className="px-5 py-4 text-slate-400">{product.classification_type || "-"}</td><td className="px-5 py-4 text-xs text-slate-500">{product.product_code}</td><td className="px-5 py-4 text-slate-400">{product.manufacturer || "-"}</td><td className="px-5 py-4 text-right font-medium tabular-nums text-white">{product.salesCount}</td><td className="relative px-3 py-2 text-right" onClick={(event) => event.stopPropagation()}><button type="button" onClick={() => setOpenProductMenu((current) => current === product.product_code ? null : product.product_code)} className="rounded-lg p-2 text-slate-500 transition hover:bg-white/10 hover:text-white" aria-label={`Actions for ${product.product_name || product.product_code}`}><MoreVertical size={18} /></button>{openProductMenu === product.product_code && <div className="absolute right-3 top-12 z-30 w-40 rounded-xl border border-white/10 bg-[#102019] p-1 text-left shadow-2xl"><button type="button" onClick={() => { setProductToDelete(product); setOpenProductMenu(null); }} className="flex w-full items-center rounded-lg px-3 py-2.5 text-sm text-red-300 transition hover:bg-red-400/10 hover:text-red-200">Delete product</button></div>}</td></tr>)}</DataTable>{hasMore && <div className="flex justify-center"><button onClick={() => void loadProductPage(catalogue.length, true)} disabled={loadingMore} className="rounded-xl border border-white/10 bg-white/[0.04] px-5 py-2.5 text-sm text-slate-300 hover:bg-white/10 disabled:opacity-60">{loadingMore ? "Loading..." : "Load more products"}</button></div>}{selectedProduct && <ProductDetailsDrawerV2 product={selectedProduct} editing={editingProduct} saving={savingProduct} onClose={() => setSelectedProduct(null)} onEdit={() => setEditingProduct((current) => !current)} onSave={() => void saveSelectedProduct()} onChange={updateSelectedProduct} />}{uploadSummary && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={() => setUploadSummary(null)}><div className="max-h-[80vh] w-full max-w-lg overflow-hidden rounded-2xl border border-white/10 bg-[#102019] shadow-2xl" onClick={(event) => event.stopPropagation()}><div className="flex items-center justify-between border-b border-white/10 px-5 py-4"><div><h3 className="text-lg font-semibold text-white">Product upload result</h3><p className="mt-1 text-xs text-slate-500">Matching product codes replace existing records. Duplicate upload rows use the last row.</p></div><button onClick={() => setUploadSummary(null)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close upload result"><X size={18} /></button></div><div className="grid grid-cols-2 gap-3 p-5"><div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-4"><p className="text-xs text-slate-400">Successful</p><p className="mt-1 text-2xl font-semibold text-emerald-300">{uploadSummary.successfulCount}</p></div><div className="rounded-xl border border-amber-400/20 bg-amber-400/10 p-4"><p className="text-xs text-slate-400">Rejected</p><p className="mt-1 text-2xl font-semibold text-amber-300">{uploadSummary.rejectedCodes.length}</p></div></div><div className="max-h-80 overflow-y-auto px-5 pb-5"><p className="mb-2 text-sm font-medium text-white">Rejected product codes</p>{uploadSummary.rejectedCodes.length ? <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">{uploadSummary.rejectedCodes.map((code) => <div key={code} className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">{code}</div>)}</div> : <p className="text-sm text-emerald-300">No products were rejected.</p>}</div></div></div>}{productToDelete && <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4" onClick={() => setProductToDelete(null)}><div className="w-full max-w-md rounded-2xl border border-red-400/20 bg-[#102019] p-6 shadow-2xl" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="Delete product confirmation"><div className="mb-4 flex items-start justify-between gap-4"><div><p className="text-xs uppercase tracking-[0.18em] text-red-300">Delete product</p><h3 className="mt-2 text-lg font-semibold text-white">{productToDelete.product_name || productToDelete.product_code}</h3></div><button type="button" onClick={() => setProductToDelete(null)} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close delete confirmation"><X size={18} /></button></div><p className="text-sm leading-6 text-slate-400">This removes the product catalogue record. Existing sales invoice history will remain unchanged.</p><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setProductToDelete(null)} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/10">Cancel</button><button type="button" onClick={() => void deleteProduct()} disabled={deletingProduct} className="rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-400 disabled:cursor-wait disabled:opacity-60">{deletingProduct ? "Deleting..." : "Delete product"}</button></div></div></div>}</DirectoryShell>;
}

function LegacySalesTeam() {
  const { rows, loading, error, reload } = useSalesRows();
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [selectedPerson, setSelectedPerson] = useState<string | null>(null);
  const [performanceTab, setPerformanceTab] = useState<"invoices" | "products">("invoices");
  const people = useMemo(() => {
    const groups = new Map<string, { name: string; branches: Set<string>; orders: Set<string>; net: number; advance: number }>();
    rows.forEach((row) => {
      const name = row.SALESPERSON || "Unspecified";
      const current = groups.get(name) || { name, branches: new Set<string>(), orders: new Set<string>(), net: 0, advance: 0 };
      if (row.BRANCH) current.branches.add(row.BRANCH);
      current.orders.add(row["SALES INVOICE"]);
      current.net += Number(row["NET AMOUNT"]) || 0;
      current.advance += Number(row["ADV AMOUNT"]) || 0;
      groups.set(name, current);
    });
    return Array.from(groups.values()).sort((a, b) => b.orders.size - a.orders.size);
  }, [rows]);
  const branches = Array.from(new Set(people.flatMap((person) => Array.from(person.branches)))).sort();
  const filtered = people.filter((person) =>
    (branchFilter === "all" || person.branches.has(branchFilter)) &&
    person.name.toLowerCase().includes(search.toLowerCase().trim())
  );
  const selectedSummary = people.find((person) => person.name === selectedPerson);
  const personOrders = useMemo(() => {
    if (!selectedPerson) return [];
    const groups = new Map<string, { invoice: string; customer: string; branch: string; net: number; advance: number }>();
    rows.filter((row) => (row.SALESPERSON || "Unspecified") === selectedPerson).forEach((row) => {
      const invoice = row["SALES INVOICE"];
      const current = groups.get(invoice) || { invoice, customer: row.CUSTOMER || "Unspecified", branch: row.BRANCH || "Unspecified", net: 0, advance: 0 };
      current.net += Number(row["NET AMOUNT"]) || 0;
      current.advance += Number(row["ADV AMOUNT"]) || 0;
      groups.set(invoice, current);
    });
    return Array.from(groups.values()).sort((a, b) => b.net - a.net);
  }, [rows, selectedPerson]);
  const personProducts = useMemo(() => {
    if (!selectedPerson) return [];
    const groups = new Map<string, { product: string; code: string; type: string; orders: Set<string>; quantity: number; net: number }>();
    rows.filter((row) => (row.SALESPERSON || "Unspecified") === selectedPerson).forEach((row) => {
      const code = row["PRODUCT CODE"] || row.PRODUCT || "UNSPECIFIED";
      const current = groups.get(code) || { product: row.PRODUCT || "Unspecified", code, type: row["PRODUCT TYPE"] || "Unspecified", orders: new Set<string>(), quantity: 0, net: 0 };
      current.orders.add(row["SALES INVOICE"]);
      current.quantity += Number(row.QTY) || 0;
      current.net += Number(row["NET AMOUNT"]) || 0;
      groups.set(code, current);
    });
    return Array.from(groups.values()).sort((a, b) => b.net - a.net);
  }, [rows, selectedPerson]);
  const personMonthlySales = useMemo(() => {
    if (!selectedPerson) return [];
    const months = new Map<string, number>();
    rows.filter((row) => (row.SALESPERSON || "Unspecified") === selectedPerson).forEach((row) => {
      const month = row.DATE?.slice(0, 7) || "Unknown";
      months.set(month, (months.get(month) || 0) + (Number(row["NET AMOUNT"]) || 0));
    });
    return Array.from(months.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([month, sales]) => ({ month, sales }));
  }, [rows, selectedPerson]);

  return <>
    <DirectoryShell title="Sales Team" subtitle="" search={search} setSearch={setSearch} loading={loading} reload={reload} error={error} icon={<Users size={18} />} showDirectoryHeader={false} extraControls={<select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-emerald-500/40"><option value="all">All branches</option>{branches.map((branch) => <option key={branch} value={branch}>{branch}</option>)}</select>}><DataTable headers={["Salesperson", "Branch", "Order count", "Net Sales"]} loading={loading} empty={!filtered.length} colSpan={4}>{filtered.map((person) => <tr key={person.name} onClick={() => { setSelectedPerson(person.name); setPerformanceTab("invoices"); }} className="cursor-pointer transition hover:bg-emerald-500/[0.04]"><td className="px-5 py-4 font-medium text-slate-200">{person.name}</td><td className="px-5 py-4 text-slate-400">{Array.from(person.branches).sort().join(", ") || "Unspecified"}</td><td className="px-5 py-4 text-right font-medium tabular-nums text-white">{person.orders.size}</td><td className="px-5 py-4 text-right tabular-nums text-white">{money(person.net)}</td></tr>)}</DataTable></DirectoryShell>
    {selectedPerson && selectedSummary && <div className="fixed inset-0 z-[70] flex justify-end bg-black/75 backdrop-blur-sm" onClick={() => setSelectedPerson(null)}><div className="animate-[slideInRight_220ms_ease-out] flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-l-2xl border border-emerald-400/20 bg-[#0b1712] shadow-2xl shadow-black/60 md:w-[80vw] md:max-w-[80vw]" onClick={(event) => event.stopPropagation()}><div className="flex shrink-0 items-start justify-between border-b border-white/[0.08] px-5 py-4 sm:px-7 sm:py-5"><div><p className="text-xs uppercase tracking-[0.16em] text-emerald-400">Performance overview</p><h3 className="mt-1 text-xl font-semibold text-white">{selectedSummary.name}</h3><p className="mt-1 text-xs text-slate-500">{Array.from(selectedSummary.branches).sort().join(", ") || "Unspecified"}</p></div><button onClick={() => setSelectedPerson(null)} aria-label="Close salesperson performance" className="rounded-xl border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button></div><div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5 sm:p-7"><div className="grid grid-cols-2 gap-3 md:grid-cols-3">{[["Order count", selectedSummary.orders.size], ["Net Sales", money(selectedSummary.net)], ["Branches", selectedSummary.branches.size]].map(([label, value]) => <div key={String(label)} className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 break-words text-lg font-semibold text-white">{value}</p></div>)}</div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"><h4 className="font-semibold text-white">Monthly Net Sales</h4><div className="mt-4 h-[280px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={personMonthlySales}><defs><linearGradient id="personMonthlySales" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#34d399" stopOpacity={0.4} /><stop offset="95%" stopColor="#34d399" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" /><XAxis dataKey="month" tickFormatter={formatMonth} stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} /><YAxis stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value) => money(Number(value))} /><Tooltip formatter={(value) => money(Number(value))} contentStyle={{ background: "#102019", border: "1px solid #ffffff20", borderRadius: 12, color: "#fff" }} /><Area type="monotone" dataKey="sales" name="Net Sales" stroke="#34d399" strokeWidth={2.5} fill="url(#personMonthlySales)" /></AreaChart></ResponsiveContainer></div></div><div className="overflow-hidden rounded-2xl border border-white/[0.08]"><div className="border-b border-white/[0.08] px-4 py-3"><p className="font-semibold text-white">Invoices</p></div><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Sales invoice</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Branch</th><th className="px-4 py-3 text-right">Net Sales</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{personOrders.map((order) => <tr key={order.invoice}><td className="px-4 py-3 font-medium text-emerald-300">{order.invoice}</td><td className="px-4 py-3 text-slate-300">{order.customer}</td><td className="px-4 py-3 text-slate-400">{order.branch}</td><td className="px-4 py-3 text-right font-medium tabular-nums text-white">{money(order.net)}</td></tr>)}</tbody></table></div></div></div></div></div>}
    {selectedPerson && selectedSummary && performanceTab === "products" && <div className="fixed inset-0 z-[80] flex justify-end bg-black/75 backdrop-blur-sm" onClick={() => setPerformanceTab("invoices")}><div className="animate-[slideInRight_220ms_ease-out] flex h-full w-full max-w-5xl flex-col overflow-hidden rounded-l-2xl border border-emerald-400/20 bg-[#0b1712] shadow-2xl shadow-black/60 md:w-[80vw] md:max-w-[80vw]" onClick={(event) => event.stopPropagation()}><div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-5 py-4 sm:px-7 sm:py-5"><div><p className="text-xs uppercase tracking-[0.16em] text-emerald-400">Performance overview</p><h3 className="mt-1 text-xl font-semibold text-white">{selectedSummary.name}</h3></div><div className="flex items-center gap-2"><div className="flex rounded-xl border border-white/10 p-1"><button onClick={() => setPerformanceTab("invoices")} className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:bg-white/10 hover:text-white">Invoices</button><button className="rounded-lg bg-emerald-400/15 px-3 py-1.5 text-xs text-emerald-300">Products</button></div><button onClick={() => setSelectedPerson(null)} aria-label="Close salesperson performance" className="rounded-xl border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button></div></div><div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7"><div className="overflow-hidden rounded-2xl border border-white/[0.08]"><div className="border-b border-white/[0.08] px-4 py-3"><p className="font-semibold text-white">Products in invoices</p><p className="mt-1 text-xs text-slate-500">Products handled by this salesperson</p></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Code</th><th className="px-4 py-3">Type</th><th className="px-4 py-3 text-right">Order count</th><th className="px-4 py-3 text-right">Quantity</th><th className="px-4 py-3 text-right">Net Sales</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{personProducts.map((product) => <tr key={product.code} className="hover:bg-emerald-500/[0.04]"><td className="px-4 py-3 font-medium text-slate-200">{product.product}</td><td className="px-4 py-3 text-xs text-slate-400">{product.code}</td><td className="px-4 py-3 text-slate-400">{product.type}</td><td className="px-4 py-3 text-right tabular-nums text-white">{product.orders.size}</td><td className="px-4 py-3 text-right tabular-nums text-slate-300">{product.quantity}</td><td className="px-4 py-3 text-right font-medium tabular-nums text-white">{money(product.net)}</td></tr>)}</tbody></table></div></div></div></div></div>}
    {selectedPerson && selectedSummary && performanceTab === "invoices" && <div className="fixed right-20 top-5 z-[75] flex rounded-xl border border-white/10 bg-[#102019] p-1 shadow-lg"><button className="rounded-lg bg-emerald-400/15 px-3 py-1.5 text-xs text-emerald-300">Invoices</button><button onClick={() => setPerformanceTab("products")} className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:bg-white/10 hover:text-white">Products</button></div>}
  </>;
}

export function SalesTeam() {
  const { rows, loading, error, reload } = useSalesRows();
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [selectedPerson, setSelectedPerson] = useState<string | null>(null);
  const [tab, setTab] = useState<"invoices" | "products">("invoices");

  const people = useMemo(() => {
    const groups = new Map<string, { name: string; branches: Set<string>; orders: Set<string>; net: number }>();
    rows.forEach((row) => {
      const name = row.SALESPERSON || "Unspecified";
      const current = groups.get(name) || { name, branches: new Set<string>(), orders: new Set<string>(), net: 0 };
      if (row.BRANCH) current.branches.add(row.BRANCH);
      current.orders.add(row["SALES INVOICE"]);
      current.net += Number(row["NET AMOUNT"]) || 0;
      groups.set(name, current);
    });
    return Array.from(groups.values()).sort((a, b) => b.orders.size - a.orders.size);
  }, [rows]);
  const branches = Array.from(new Set(people.flatMap((person) => Array.from(person.branches)))).sort();
  const filtered = people.filter((person) => (branchFilter === "all" || person.branches.has(branchFilter)) && person.name.toLowerCase().includes(search.toLowerCase().trim()));
  const selected = people.find((person) => person.name === selectedPerson);

  const invoices = useMemo(() => {
    if (!selectedPerson) return [];
    const groups = new Map<string, { invoice: string; customer: string; branch: string; net: number }>();
    rows.filter((row) => (row.SALESPERSON || "Unspecified") === selectedPerson).forEach((row) => {
      const invoice = row["SALES INVOICE"];
      const current = groups.get(invoice) || { invoice, customer: row.CUSTOMER || "Unspecified", branch: row.BRANCH || "Unspecified", net: 0 };
      current.net += Number(row["NET AMOUNT"]) || 0;
      groups.set(invoice, current);
    });
    return Array.from(groups.values()).sort((a, b) => b.net - a.net);
  }, [rows, selectedPerson]);

  const products = useMemo(() => {
    if (!selectedPerson) return [];
    const groups = new Map<string, { product: string; code: string; type: string; orders: Set<string>; quantity: number; net: number }>();
    rows.filter((row) => (row.SALESPERSON || "Unspecified") === selectedPerson).forEach((row) => {
      const code = row["PRODUCT CODE"] || row.PRODUCT || "UNSPECIFIED";
      const current = groups.get(code) || { product: row.PRODUCT || "Unspecified", code, type: row["PRODUCT TYPE"] || "Unspecified", orders: new Set<string>(), quantity: 0, net: 0 };
      current.orders.add(row["SALES INVOICE"]);
      current.quantity += Number(row.QTY) || 0;
      current.net += Number(row["NET AMOUNT"]) || 0;
      groups.set(code, current);
    });
    return Array.from(groups.values()).sort((a, b) => b.net - a.net);
  }, [rows, selectedPerson]);

  const monthlySales = useMemo(() => {
    if (!selectedPerson) return [];
    const months = new Map<string, number>();
    rows.filter((row) => (row.SALESPERSON || "Unspecified") === selectedPerson).forEach((row) => {
      const month = row.DATE?.slice(0, 7) || "Unknown";
      months.set(month, (months.get(month) || 0) + (Number(row["NET AMOUNT"]) || 0));
    });
    return Array.from(months.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([month, sales]) => ({ month, sales }));
  }, [rows, selectedPerson]);

  return <>
    <DirectoryShell title="Sales Team" subtitle="" search={search} setSearch={setSearch} loading={loading} reload={reload} error={error} icon={<Users size={18} />} showDirectoryHeader={false} extraControls={<select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)} className="rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-emerald-500/40"><option value="all">All branches</option>{branches.map((branch) => <option key={branch} value={branch}>{branch}</option>)}</select>}><DataTable headers={["Salesperson", "Branch", "Order count", "Net Sales"]} loading={loading} empty={!filtered.length} colSpan={4}>{filtered.map((person) => <tr key={person.name} onClick={() => { setSelectedPerson(person.name); setTab("invoices"); }} className="cursor-pointer transition hover:bg-emerald-500/[0.04]"><td className="px-5 py-4 font-medium text-slate-200">{person.name}</td><td className="px-5 py-4 text-slate-400">{Array.from(person.branches).sort().join(", ") || "Unspecified"}</td><td className="px-5 py-4 text-right font-medium tabular-nums text-white">{person.orders.size}</td><td className="px-5 py-4 text-right tabular-nums text-white">{money(person.net)}</td></tr>)}</DataTable></DirectoryShell>

    {selected && <div className="fixed inset-0 z-[70] flex justify-end bg-black/75 backdrop-blur-sm" onClick={() => setSelectedPerson(null)}><div className="animate-[slideInRight_220ms_ease-out] flex h-full w-full flex-col overflow-hidden rounded-l-2xl border border-emerald-400/20 bg-[#0b1712] shadow-2xl shadow-black/60 md:w-[80vw] md:max-w-[80vw]" onClick={(event) => event.stopPropagation()}><div className="flex shrink-0 items-start justify-between border-b border-white/[0.08] px-5 py-4 sm:px-7 sm:py-5"><div><p className="text-xs uppercase tracking-[0.16em] text-emerald-400">Performance overview</p><h3 className="mt-1 text-xl font-semibold text-white">{selected.name}</h3><p className="mt-1 text-xs text-slate-500">{Array.from(selected.branches).sort().join(", ") || "Unspecified"}</p></div><div className="flex items-center gap-2"><div className="flex rounded-xl border border-white/10 p-1"><button onClick={() => setTab("invoices")} className={`rounded-lg px-3 py-1.5 text-xs ${tab === "invoices" ? "bg-emerald-400/15 text-emerald-300" : "text-slate-400 hover:bg-white/10 hover:text-white"}`}>Invoices</button><button onClick={() => setTab("products")} className={`rounded-lg px-3 py-1.5 text-xs ${tab === "products" ? "bg-emerald-400/15 text-emerald-300" : "text-slate-400 hover:bg-white/10 hover:text-white"}`}>Products</button></div><button onClick={() => setSelectedPerson(null)} aria-label="Close salesperson performance" className="rounded-xl border border-white/10 p-2 text-slate-400 hover:bg-white/10 hover:text-white"><X size={18} /></button></div></div><div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5 sm:p-7"><div className="grid grid-cols-2 gap-3 md:grid-cols-3">{[["Order count", selected.orders.size], ["Net Sales", money(selected.net)], ["Branches", selected.branches.size]].map(([label, value]) => <div key={String(label)} className="rounded-2xl border border-white/[0.08] bg-white/[0.035] p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-2 break-words text-lg font-semibold text-white">{value}</p></div>)}</div><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"><h4 className="font-semibold text-white">Monthly Net Sales</h4><div className="mt-4 h-[280px]"><ResponsiveContainer width="100%" height="100%"><AreaChart data={monthlySales}><CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" /><XAxis dataKey="month" tickFormatter={formatMonth} stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} /><YAxis stroke="#64748b" tick={{ fill: "#94a3b8", fontSize: 10 }} tickFormatter={(value) => money(Number(value))} /><Tooltip formatter={(value) => money(Number(value))} contentStyle={{ background: "#102019", border: "1px solid #ffffff20", borderRadius: 12, color: "#fff" }} /><Area type="monotone" dataKey="sales" name="Net Sales" stroke="#34d399" strokeWidth={2.5} fill="#34d399" fillOpacity={0.18} /></AreaChart></ResponsiveContainer></div></div>{tab === "invoices" ? <div className="overflow-hidden rounded-2xl border border-white/[0.08]"><div className="border-b border-white/[0.08] px-4 py-3"><p className="font-semibold text-white">Invoices</p></div><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Sales invoice</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Branch</th><th className="px-4 py-3 text-right">Net Sales</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{invoices.map((invoice) => <tr key={invoice.invoice}><td className="px-4 py-3 font-medium text-emerald-300">{invoice.invoice}</td><td className="px-4 py-3 text-slate-300">{invoice.customer}</td><td className="px-4 py-3 text-slate-400">{invoice.branch}</td><td className="px-4 py-3 text-right font-medium tabular-nums text-white">{money(invoice.net)}</td></tr>)}</tbody></table></div></div> : <div className="overflow-hidden rounded-2xl border border-white/[0.08]"><div className="border-b border-white/[0.08] px-4 py-3"><p className="font-semibold text-white">Products</p></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-white/[0.04] text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Product</th><th className="px-4 py-3">Code</th><th className="px-4 py-3">Type</th><th className="px-4 py-3 text-right">Order count</th><th className="px-4 py-3 text-right">Quantity</th><th className="px-4 py-3 text-right">Net Sales</th></tr></thead><tbody className="divide-y divide-white/[0.06]">{products.map((product) => <tr key={product.code}><td className="px-4 py-3 font-medium text-slate-200">{product.product}</td><td className="px-4 py-3 text-xs text-slate-400">{product.code}</td><td className="px-4 py-3 text-slate-400">{product.type}</td><td className="px-4 py-3 text-right tabular-nums text-white">{product.orders.size}</td><td className="px-4 py-3 text-right tabular-nums text-slate-300">{product.quantity}</td><td className="px-4 py-3 text-right font-medium tabular-nums text-white">{money(product.net)}</td></tr>)}</tbody></table></div></div>}</div></div></div>}
  </>;
}

function ProductDetailsDrawer({ product, editing, saving, onClose, onEdit, onSave, onChange }: { product: ProductRecord & { salesCount: number }; editing: boolean; saving: boolean; onClose: () => void; onEdit: () => void; onSave: () => void; onChange: (field: keyof ProductRecord, value: string | number | null) => void }) {
  const textFields: Array<[keyof ProductRecord, string]> = [["product_name", "Product"], ["category", "Category"], ["category_type", "Category Type"], ["product_classification", "Classification"], ["classification_type", "CLASS TYPE"], ["product_type", "Product Type"], ["model_part_number", "Model / Part Number"], ["manufacturer", "Manufacturer"], ["description", "Description"]];
  return <div className="fixed inset-0 z-[90] flex justify-end bg-black/70 backdrop-blur-sm" onClick={onClose}><aside className="flex h-full w-full flex-col border-l border-emerald-400/20 bg-[#0b1712] shadow-2xl md:w-[60vw] md:max-w-none" onClick={(event) => event.stopPropagation()}><div className="flex items-start justify-between border-b border-white/10 px-6 py-5"><div><p className="text-xs uppercase tracking-[0.16em] text-emerald-400">Product details</p><h2 className="mt-1 text-xl font-semibold text-white">{product.product_name || "-"}</h2><p className="mt-1 text-xs text-slate-500">{product.product_code}</p></div><button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close product details"><X size={18} /></button></div><div className="min-h-0 flex-1 overflow-y-auto p-6"><div className="mb-5 grid grid-cols-2 gap-3"><div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Sales count</p><p className="mt-1 text-2xl font-semibold text-emerald-300">{product.salesCount}</p></div><div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-500">Product ID</p><p className="mt-1 break-all text-sm font-medium text-white">{product.product_id || "-"}</p></div></div><div className="space-y-4">{textFields.map(([field, label]) => <label key={field} className="block"><span className="mb-1.5 block text-xs text-slate-500">{label}</span>{editing ? <textarea value={String(product[field] ?? "")} onChange={(event) => onChange(field, event.target.value)} rows={field === "description" ? 3 : 1} className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400/50" /> : <p className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-sm text-slate-200">{String(product[field] || "-")}</p>}</label>)}{([ ["unit_price", "Unit Price"], ["installation_price", "Installation Price"] ] as Array<["unit_price" | "installation_price", string]>).map(([field, label]) => <label key={field} className="block"><span className="mb-1.5 block text-xs text-slate-500">{label}</span>{editing ? <input type="number" value={product[field] ?? ""} onChange={(event) => onChange(field, event.target.value === "" ? null : Number(event.target.value))} className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm text-white outline-none focus:border-emerald-400/50" /> : <p className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-sm text-slate-200">{product[field] ?? "-"}</p>}</label>)}</div></div><div className="border-t border-white/10 p-5">{editing ? <div className="flex gap-2"><button onClick={onSave} disabled={saving} className="flex-1 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-medium text-[#07130d] disabled:opacity-60">{saving ? "Saving..." : "Save changes"}</button><button onClick={onEdit} disabled={saving} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300">Cancel</button></div> : <button onClick={onEdit} className="w-full rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-medium text-[#07130d]">Edit product</button>}</div></aside></div>;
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
  const matches = options.filter((option) => option.toLowerCase().includes(query.toLowerCase())).slice(0, 100);
  return <div ref={containerRef} className="relative w-full min-w-0"><div className="flex items-center rounded-xl border border-white/10 bg-[#101c18] px-3 py-2.5"><Search size={15} className="mr-2 shrink-0 text-slate-500" /><input value={open ? query : value.length === 1 ? value[0] : value.length > 1 ? `${value.length} selected` : ""} onFocus={() => { setOpen(true); setQuery(""); }} onChange={(event) => { setOpen(true); setQuery(event.target.value); }} placeholder={`All ${placeholder}`} className="min-w-0 flex-1 bg-transparent text-sm text-slate-300 outline-none placeholder:text-slate-500" />{value.length > 0 && <button onClick={() => { onChange([]); setQuery(""); }} className="ml-2 text-slate-500 hover:text-white" aria-label={`Clear ${placeholder}`}><X size={14} /></button>}</div>{open && <div className="absolute left-0 top-full z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-white/10 bg-[#102019] p-1 shadow-2xl">{matches.length ? matches.map((option) => <button key={option} onMouseDown={(event) => event.preventDefault()} onClick={() => onChange(value.includes(option) ? value.filter((item) => item !== option) : [...value, option])} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-300 hover:bg-emerald-400/10 hover:text-white"><span className={`flex h-4 w-4 items-center justify-center rounded border ${value.includes(option) ? "border-emerald-400 bg-emerald-400 text-[#07130d]" : "border-white/20"}`}>{value.includes(option) ? "✓" : ""}</span>{option}</button>) : <p className="px-3 py-3 text-sm text-slate-500">No matches found</p>}{matches.length === 100 && <p className="px-3 py-2 text-xs text-slate-600">Type to narrow the results</p>}</div>}</div>;
}

function DirectoryShell({ title, subtitle, search, setSearch, loading, reload, error, icon, showDirectoryHeader = true, titleInControls = false, extraControls, children }: { title: string; subtitle: string; search: string; setSearch: (value: string) => void; loading: boolean; reload: () => Promise<void>; error: string; icon: React.ReactNode; showDirectoryHeader?: boolean; titleInControls?: boolean; extraControls?: React.ReactNode; children: React.ReactNode }) {
  return <div className="space-y-6"><div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">{!titleInControls && <div><h2 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h2>{subtitle && <p className="mt-2 text-sm text-slate-500">{subtitle}</p>}</div>}<div className={titleInControls ? "flex w-full flex-wrap justify-end gap-2" : "flex flex-wrap justify-end gap-2"}>{extraControls}<div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={`Search ${title.toLowerCase()}...`} className="w-full rounded-xl border border-white/10 bg-white/[0.04] py-2.5 pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-emerald-500/40 sm:w-64" /></div><button onClick={() => void reload()} className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5 text-slate-400 hover:bg-white/10 hover:text-white" aria-label={`Refresh ${title}`}><RefreshCw size={17} className={loading ? "animate-spin" : ""} /></button></div></div>{error && <div className="rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm text-red-200">{error}</div>}{showDirectoryHeader && <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-5 py-4"><div className="rounded-xl bg-emerald-500/10 p-2 text-emerald-400">{icon}</div><div><p className="font-semibold text-white">{title} directory</p><p className="text-xs text-slate-500">Click refresh after importing new invoice data.</p></div></div>}{children}</div>;
}

function DataTable({ headers, loading, empty, colSpan, children }: { headers: string[]; loading: boolean; empty: boolean; colSpan: number; children: React.ReactNode }) {
  const numericHeaders = new Set(["Products", "Advance", "Order count", "Net Sales", "Advance received"]);
  return <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.025]"><div className="overflow-x-auto"><table className="w-full min-w-[950px] text-left text-sm"><thead className="bg-white/[0.025] text-xs uppercase tracking-wider text-slate-500"><tr>{headers.map((header) => <th key={header} className={`px-5 py-4 font-medium ${numericHeaders.has(header) ? "text-right" : "text-left"}`}>{header}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.05]">{loading ? <tr><td colSpan={colSpan} className="px-5 py-16 text-center text-slate-500">Loading...</td></tr> : children}{!loading && empty && <tr><td colSpan={colSpan} className="px-5 py-16 text-center text-sm text-slate-500">No data available. Import sales invoice data to create this directory.</td></tr>}</tbody></table></div></div>;
}
