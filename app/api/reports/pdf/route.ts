import { NextRequest } from "next/server";
import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";

export async function GET(request: NextRequest) {
  const reportUrl = new URL("/modules/reports", request.url);
  request.nextUrl.searchParams.forEach((value, key) => reportUrl.searchParams.append(key, value));
  reportUrl.searchParams.set("pdf", "1");

  const browser = await puppeteer.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: true,
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1600, height: 1200, deviceScaleFactor: 1 });
    await page.goto(reportUrl.toString(), { waitUntil: "networkidle0" });
    await page.waitForFunction(() => document.querySelector('[data-report-ready="true"]') !== null, { timeout: 30000 });
    const reportTitles: Record<string, string> = { "product-sales": "Product Sales", "spare-sales": "Spare Parts Sales", customers: "Customers", "sales-team": "Sales Team", products: "Products", "spare-parts": "Spare Parts" };
    await page.evaluate((title) => {
      const main = document.querySelector("main");
      if (!main) return;
      const cover = document.createElement("section"); cover.className = "pdf-generated-cover";
      const eyebrow = document.createElement("p"); eyebrow.textContent = "FACTORYOS - MANAGEMENT REPORT";
      const heading = document.createElement("h1"); heading.textContent = title;
      const subtitle = document.createElement("p"); subtitle.textContent = "Sales performance, trends, and key business insights";
      const line = document.createElement("div"); line.className = "pdf-generated-cover-line";
      cover.append(eyebrow, heading, subtitle, line); main.prepend(cover);
    }, reportTitles[request.nextUrl.searchParams.get("selected") || "product-sales"] || "Reports");
    const pdf = await page.pdf({ format: "A4", landscape: true, printBackground: true, preferCSSPageSize: true, margin: { top: "12mm", right: "10mm", bottom: "12mm", left: "10mm" }, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: '<div style="width:100%;font:9px Arial;color:#64748b;text-align:center">FactoryOS Reports - <span class="pageNumber"></span> / <span class="totalPages"></span></div>' });

  const filename = `FactoryOS-${request.nextUrl.searchParams.get("selected") || "Report"}-${new Date().toISOString().slice(0, 10)}.pdf`.replace(/[^a-z0-9_.-]/gi, "-");
  const body = new ArrayBuffer(pdf.byteLength); new Uint8Array(body).set(pdf);
    return new Response(body, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } });
  } finally {
    await browser.close();
  }
}
