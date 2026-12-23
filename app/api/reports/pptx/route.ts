import { NextRequest } from "next/server";
import { existsSync } from "node:fs";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import PptxGenJS from "pptxgenjs";
import { generateReportAnalysis } from "@/lib/ai/reportAnalysis";

type Metric = { name: string; value: number };
type Product = { name: string; code: string; quantity: number; sales: number; invoices?: string[] };
type ReportPayload = {
  title: string; selected: string; year: string; month: string; customerType: string;
  total: number; invoices: number; customers: number; quantity: number;
  trend: Array<{ month: string; sales: number }>;
  topCustomers: Array<{ customer: string; invoices: number; quantity: number; sales: number }>;
  topProducts: Product[];
  topInvoices: Array<{ invoice: string; date: string; customer: string; quantity: number; sales: number }>;
  branches: Array<{ branch: string; customers: number; sales: number; netSales: number }>;
  classifications: Metric[]; engineers: Metric[];
  salesTeam: Array<{ agent: string; salesByYear: Record<string, number> }>;
};

const reportTitles: Record<string, string> = {
  "product-sales": "Product Sales", "spare-sales": "Spare Parts Sales", customers: "Customers",
  branches: "Branches", "sales-team": "Sales Team", products: "Products", "spare-parts": "Spare Parts",
};
const money = (value: number) => `SAR ${new Intl.NumberFormat("en-AE", { maximumFractionDigits: 0 }).format(value || 0)}`;
const safeName = (value: string) => value.replace(/[^a-z0-9_.-]/gi, "-");
const shortLabel = (value: string, max = 28) => value.length > max ? `${value.slice(0, max - 1)}…` : value;

const resolveBrowserPath = async () => {
  const configured = process.env.CHROME_EXECUTABLE_PATH;
  if (configured && existsSync(configured)) return configured;
  const localCandidates = [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Users\\Grand Cafe\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe",
  ];
  const local = localCandidates.find((candidate) => existsSync(candidate));
  if (local) return local;
  const bundled = await chromium.executablePath();
  if (bundled && existsSync(bundled)) return bundled;
  throw new Error("Chrome/Chromium was not found. Set CHROME_EXECUTABLE_PATH to a browser executable.");
};

const addTitle = (pptx: PptxGenJS, slide: PptxGenJS.Slide, title: string, subtitle?: string) => {
  slide.addText(title, { x: 0.55, y: 0.35, w: 12.2, h: 0.35, fontFace: "Arial", fontSize: 23, bold: true, color: "FFFFFF", margin: 0 });
  if (subtitle) slide.addText(subtitle, { x: 0.55, y: 0.78, w: 12.2, h: 0.22, fontFace: "Arial", fontSize: 10, color: "94A3B8", margin: 0 });
  slide.addShape(pptx.ShapeType.line, { x: 0.55, y: 1.08, w: 12.2, h: 0, line: { color: "1F4536", width: 1 } });
};

const addKpis = (pptx: PptxGenJS, slide: PptxGenJS.Slide, payload: ReportPayload) => {
  const cards = [["Net sales", money(payload.total), "34D399"], ["Invoices", payload.invoices.toLocaleString(), "38BDF8"], ["Customers", payload.customers.toLocaleString(), "A78BFA"], ["Quantity", payload.quantity.toLocaleString(), "FBBF24"]];
  cards.forEach(([label, value, color], index) => {
    const x = 0.55 + index * 3.16;
    slide.addShape(pptx.ShapeType.roundRect, { x, y: 1.45, w: 2.82, h: 1.15, rectRadius: 0.08, fill: { color: "0D2119" }, line: { color: "1F4536", width: 1 } });
    slide.addText(label, { x: x + 0.18, y: 1.68, w: 2.4, h: 0.18, fontFace: "Arial", fontSize: 10, color: "94A3B8", margin: 0 });
    slide.addText(value, { x: x + 0.18, y: 2.02, w: 2.45, h: 0.3, fontFace: "Arial", fontSize: 19, bold: true, color, margin: 0, fit: "shrink" });
  });
};

const addBarChart = (pptx: PptxGenJS, slide: PptxGenJS.Slide, title: string, data: Metric[], x: number, y: number, w: number, h: number, color = "38BDF8") => {
  const rows = data.filter((entry) => Number(entry.value) > 0).slice(0, 20);
  if (!rows.length) {
    slide.addText("No data available for the selected filters.", { x, y: y + h / 2, w, h: 0.3, fontFace: "Arial", fontSize: 12, color: "64748B", align: "center", margin: 0 });
    return;
  }
  slide.addText(title, { x, y, w, h: 0.25, fontFace: "Arial", fontSize: 14, bold: true, color: "FFFFFF", margin: 0 });
  slide.addChart(pptx.ChartType.bar, [{ name: title, labels: rows.map((entry) => entry.name), values: rows.map((entry) => entry.value) }], {
    x, y: y + 0.35, w, h: h - 0.35, catAxisLabelFontFace: "Arial", catAxisLabelFontSize: 9, catAxisLabelColor: "94A3B8",
    valAxisLabelFontFace: "Arial", valAxisLabelFontSize: 9, valAxisLabelColor: "64748B", valGridLine: { color: "1F4536" },
    barDir: "bar", showLegend: false, showTitle: false, showValue: true, dataLabelColor: "CBD5E1", dataLabelPosition: "outEnd", chartColors: [color],
    showValAxisTitle: false, showCatAxisTitle: false,
  });
};

const addTable = (slide: PptxGenJS.Slide, headers: string[], rows: string[][], x: number, y: number, w: number, h: number) => {
  slide.addTable([headers, ...rows] as never, { x, y, w, h, fontFace: "Arial", fontSize: 9, color: "D7E3DD", border: { type: "solid", color: "1F4536", pt: 0.6 }, fill: { color: "0D2119" }, margin: 0.08, bold: false, valign: "middle", rowH: 0.28, colW: headers.map((_, index) => index === 0 ? 2.8 : 1.45) });
};

const addAnalysisSlide = (pptx: PptxGenJS, analysis: string) => {
  const slide = pptx.addSlide(); slide.background = { color: "07130E" }; addTitle(pptx, slide, "AI analysis", "Generated from the active report filters and values");
  slide.addShape(pptx.ShapeType.roundRect, { x: 0.75, y: 1.55, w: 11.8, h: 4.9, rectRadius: 0.08, fill: { color: "0D2119" }, line: { color: "1F4536", width: 1 } });
  slide.addText(analysis.slice(0, 5000), { x: 1.05, y: 1.9, w: 11.15, h: 4.25, fontFace: "Arial", fontSize: 15, color: "D7E3DD", breakLine: false, fit: "shrink", margin: 0.05, valign: "top" });
};

const buildPresentation = (payload: ReportPayload, analysis?: string | null) => {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE"; pptx.author = "FactoryOS"; pptx.company = "FactoryOS"; pptx.subject = `${payload.title} report`; pptx.title = `${payload.title} report`;
  pptx.theme = { headFontFace: "Arial", bodyFontFace: "Arial" };

  const cover = pptx.addSlide(); cover.background = { color: "07130E" };
  cover.addText("FACTORYOS", { x: 0.8, y: 1.05, w: 4, h: 0.25, fontFace: "Arial", fontSize: 16, bold: true, color: "34D399", charSpacing: 2, margin: 0 });
  cover.addText(payload.title, { x: 0.8, y: 2, w: 11.6, h: 0.65, fontFace: "Arial", fontSize: 32, bold: true, color: "FFFFFF", margin: 0 });
  cover.addText("Editable management report", { x: 0.8, y: 2.85, w: 6, h: 0.25, fontFace: "Arial", fontSize: 17, color: "94A3B8", margin: 0 });
  cover.addShape(pptx.ShapeType.line, { x: 0.8, y: 3.5, w: 2.2, h: 0, line: { color: "34D399", width: 2 } });
  cover.addText(`Filters: ${payload.customerType} | ${payload.year === "all" ? "All years" : payload.year} | ${payload.month === "all" ? "All months" : payload.month}`, { x: 0.8, y: 6.35, w: 10, h: 0.25, fontFace: "Arial", fontSize: 11, color: "64748B", margin: 0 });

  const overview = pptx.addSlide(); overview.background = { color: "07130E" }; addTitle(pptx, overview, `${payload.title} overview`, "Summary of the selected report scope"); addKpis(pptx, overview, payload);
  const trend = pptx.addSlide(); trend.background = { color: "07130E" }; addTitle(pptx, trend, "Sales trend", "Editable values from the active report filters"); addBarChart(pptx, trend, "Net sales by period", payload.trend.map((entry) => ({ name: entry.month, value: entry.sales })), 0.65, 1.4, 12, 5.4, "34D399");

  if (payload.selected === "customers") {
    const slide = pptx.addSlide(); slide.background = { color: "07130E" }; addTitle(pptx, slide, "Top customers by net sales"); addBarChart(pptx, slide, "Customer ranking", payload.topCustomers.map((entry) => ({ name: shortLabel(entry.customer), value: entry.sales })), 0.55, 1.25, 12.2, 5.65, "38BDF8");
    const table = pptx.addSlide(); table.background = { color: "07130E" }; addTitle(pptx, table, "Top customers — detail table"); addTable(table, ["Customer", "Invoices", "Qty", "Net sales"], payload.topCustomers.slice(0, 15).map((entry) => [entry.customer, String(entry.invoices), String(entry.quantity), money(entry.sales)]), 0.55, 1.35, 12.2, 5.75);
  } else if (payload.selected === "branches") {
    const slide = pptx.addSlide(); slide.background = { color: "07130E" }; addTitle(pptx, slide, "Branch performance"); addBarChart(pptx, slide, "Net sales by branch", payload.branches.map((entry) => ({ name: shortLabel(entry.branch), value: entry.netSales })), 0.55, 1.25, 12.2, 5.65, "FBBF24");
    const table = pptx.addSlide(); table.background = { color: "07130E" }; addTitle(pptx, table, "Branch performance — detail table"); addTable(table, ["Branch", "Customers", "Sales count", "Net sales"], payload.branches.map((entry) => [entry.branch, String(entry.customers), String(entry.sales), money(entry.netSales)]), 0.55, 1.35, 12.2, 5.75);
  } else if (payload.selected === "sales-team") {
    const slide = pptx.addSlide(); slide.background = { color: "07130E" }; addTitle(pptx, slide, "Sales team performance"); const years = [...new Set(payload.salesTeam.flatMap((entry) => Object.keys(entry.salesByYear)))].sort(); addTable(slide, ["Agent", ...years], payload.salesTeam.slice(0, 20).map((entry) => [entry.agent, ...years.map((year) => money(entry.salesByYear[year] ?? 0))]), 0.55, 1.35, 12.2, 5.75);
  } else {
    const slide = pptx.addSlide(); slide.background = { color: "07130E" }; addTitle(pptx, slide, "Top products by net sales"); addBarChart(pptx, slide, "Product ranking", payload.topProducts.slice(0, 12).map((entry) => ({ name: shortLabel(entry.name), value: entry.sales })), 0.55, 1.25, 12.2, 5.65, "34D399");
    const table = pptx.addSlide(); table.background = { color: "07130E" }; addTitle(pptx, table, "Top products — detail table"); addTable(table, ["Product", "Code", "Qty", "Net sales"], payload.topProducts.slice(0, 15).map((entry) => [entry.name, entry.code, String(entry.quantity), money(entry.sales)]), 0.55, 1.35, 12.2, 5.75);
    if (payload.topInvoices.length) { const invoices = pptx.addSlide(); invoices.background = { color: "07130E" }; addTitle(pptx, invoices, "Top invoices by net sales"); addTable(invoices, ["Invoice", "Date", "Customer", "Qty", "Net sales"], payload.topInvoices.slice(0, 15).map((entry) => [entry.invoice, entry.date, entry.customer, String(entry.quantity), money(entry.sales)]), 0.55, 1.35, 12.2, 5.75); }
  }
  if (analysis) addAnalysisSlide(pptx, analysis);
  return pptx;
};

export async function GET(request: NextRequest) {
  const selected = request.nextUrl.searchParams.get("selected") || "product-sales";
  const title = reportTitles[selected] || "Reports";
  const reportUrl = new URL("/modules/reports", request.url);
  request.nextUrl.searchParams.forEach((value, key) => reportUrl.searchParams.append(key, value));
  reportUrl.searchParams.set("ppt", "1");
  const browser = await puppeteer.launch({ args: chromium.args, executablePath: await resolveBrowserPath(), headless: true });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1 });
    await page.goto(reportUrl.toString(), { waitUntil: "networkidle0" });
    await page.waitForFunction(() => document.querySelector('[data-report-ready="true"]') !== null && document.body.dataset.factoryosReport, { timeout: 30000 });
    const payload = await page.evaluate(() => JSON.parse(document.body.dataset.factoryosReport || "{}")) as ReportPayload;
    payload.title = payload.title || title;
    let analysis: string | null = null;
    try {
      analysis = await generateReportAnalysis({ question: "Create an executive summary of this report. State the three most important findings, any risks or anomalies, and three practical next actions.", report: payload });
    } catch (error) {
      console.error("AI report analysis failed; continuing without the AI slide", error);
    }
    const pptx = buildPresentation(payload, analysis);
    const output = await pptx.write({ outputType: "nodebuffer" }) as Buffer;
    const filename = `FactoryOS-${safeName(payload.title)}-${new Date().toISOString().slice(0, 10)}.pptx`;
    return new Response(new Uint8Array(output), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } });
  } finally {
    await browser.close();
  }
}
