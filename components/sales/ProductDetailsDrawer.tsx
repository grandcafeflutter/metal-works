"use client";

import { Package, X } from "lucide-react";

type Product = {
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
  salesCount: number;
};

type EditableProduct = Omit<Product, "salesCount">;

type Props = {
  product: Product;
  editing: boolean;
  saving: boolean;
  onClose: () => void;
  onEdit: () => void;
  onSave: () => void;
  onChange: (field: keyof EditableProduct, value: string | number | null) => void;
};

export default function ProductDetailsDrawer({ product, editing, saving, onClose, onEdit, onSave, onChange }: Props) {
  const fields: Array<[keyof EditableProduct, string]> = [["product_name", "Product"], ["category", "Category"], ["category_type", "Category Type"], ["product_classification", "Classification"], ["classification_type", "Class Type"], ["product_type", "Product Type"], ["model_part_number", "Model / Part Number"], ["manufacturer", "Manufacturer"]];
  const fieldValue = (field: keyof EditableProduct) => editing ? <input value={String(product[field] ?? "")} onChange={(event) => onChange(field, event.target.value)} className="w-full rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none focus:border-emerald-400/50" /> : <p className="truncate rounded-lg bg-white/[0.04] px-3 py-2 text-sm font-medium text-slate-200">{String(product[field] || "-")}</p>;

  return <div className="fixed inset-0 z-[90] flex justify-end bg-black/70 backdrop-blur-sm" onClick={onClose}>
    <aside className="flex h-full w-full flex-col border-l border-emerald-400/20 bg-[#0b1712] shadow-2xl md:w-[60vw]" onClick={(event) => event.stopPropagation()}>
      <header className="shrink-0 border-b border-white/10 bg-gradient-to-r from-emerald-500/20 via-teal-400/10 to-transparent px-6 py-5">
        <div className="flex items-start justify-between"><div className="flex items-center gap-3"><div className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3 text-emerald-300"><Package size={24} /></div><div><p className="text-xs uppercase tracking-[0.16em] text-emerald-400">Product Preview</p><h2 className="mt-1 text-xl font-semibold text-white">{product.product_name || "-"}</h2><p className="mt-1 text-xs text-slate-400">{product.product_code}</p></div></div><button onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white" aria-label="Close product details"><X size={18} /></button></div>
        <div className="mt-4 flex flex-wrap gap-2"><span className="rounded-lg bg-sky-400/10 px-2.5 py-1 text-xs font-medium text-sky-300">{product.category_type || "-"}</span><span className="rounded-lg bg-violet-400/10 px-2.5 py-1 text-xs font-medium text-violet-300">{product.classification_type || "-"}</span><span className="rounded-lg bg-emerald-400/10 px-2.5 py-1 text-xs font-medium text-emerald-300">{product.manufacturer || "-"}</span></div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
        <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-[1fr_220px]"><div className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"><p className="text-xs text-slate-500">Product ID</p><p className="mt-2 break-all text-sm font-semibold text-white">{product.product_id || "-"}</p><p className="mt-4 text-xs text-slate-500">Product code</p><p className="mt-2 text-sm font-medium text-emerald-300">{product.product_code}</p></div><div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4"><p className="text-xs text-emerald-200/70">Sales count</p><p className="mt-2 text-3xl font-semibold text-emerald-300">{product.salesCount}</p><p className="mt-1 text-xs text-emerald-200/60">Orders linked to product</p></div></div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_0.85fr]"><section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"><div className="mb-4 flex items-center gap-2 border-b border-white/[0.08] pb-3"><Package size={18} className="text-emerald-400" /><h3 className="font-semibold text-white">Key Details</h3></div><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{fields.map(([field, label]) => <label key={field} className="min-w-0"><span className="mb-1 block text-[11px] text-slate-500">{label}</span>{fieldValue(field)}</label>)}</div></section><div className="space-y-5"><section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"><div className="mb-4 flex items-center gap-2 border-b border-white/[0.08] pb-3"><span className="text-lg text-emerald-400">¤</span><h3 className="font-semibold text-white">Pricing Details</h3></div><div className="space-y-3">{([["unit_price", "Unit Price"], ["installation_price", "Installation Price"]] as Array<["unit_price" | "installation_price", string]>).map(([field, label]) => <label key={field} className="block"><span className="mb-1 block text-[11px] text-slate-500">{label}</span>{editing ? <input type="number" value={product[field] ?? ""} onChange={(event) => onChange(field, event.target.value === "" ? null : Number(event.target.value))} className="w-full rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none focus:border-emerald-400/50" /> : <p className="rounded-lg bg-white/[0.04] px-3 py-2 text-sm font-medium text-slate-200">{product[field] ?? "-"}</p>}</label>)}</div></section><section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4"><div className="mb-4 flex items-center gap-2 border-b border-white/[0.08] pb-3"><span className="text-lg text-emerald-400">≡</span><h3 className="font-semibold text-white">Description</h3></div>{editing ? <textarea value={String(product.description ?? "")} onChange={(event) => onChange("description", event.target.value)} rows={5} className="w-full rounded-lg border border-white/10 bg-white/[0.05] px-3 py-2 text-sm text-white outline-none focus:border-emerald-400/50" /> : <p className="min-h-24 rounded-lg bg-white/[0.04] px-3 py-3 text-sm italic text-slate-400">{product.description || "No product description available."}</p>}</section></div></div>
      </div>
      <footer className="shrink-0 border-t border-white/10 bg-[#0b1712] p-5">{editing ? <div className="flex gap-2"><button onClick={onSave} disabled={saving} className="flex-1 rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-medium text-[#07130d] disabled:opacity-60">{saving ? "Saving..." : "Save changes"}</button><button onClick={onEdit} disabled={saving} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300">Cancel</button></div> : <button onClick={onEdit} className="w-full rounded-xl bg-emerald-400 px-4 py-2.5 text-sm font-medium text-[#07130d] hover:bg-emerald-300">Edit product</button>}</footer>
    </aside>
  </div>;
}
