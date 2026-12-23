import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";

type AnalysisInput = { question: string; report: unknown };

export async function generateReportAnalysis({ question, report }: AnalysisInput) {
  const prompt = `You are the FactoryOS business analyst. Analyze only the supplied report data. Be concise, factual, and useful. Do not invent numbers. Use short headings and bullets. Mention when the data is insufficient.\n\n${question}\n\nReport data:\n${JSON.stringify(report)}`;
  const provider = (process.env.AI_PROVIDER || "openai").toLowerCase();
  if (provider === "gemini") {
    if (!process.env.GEMINI_API_KEY) return null;
    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const response = await client.models.generateContent({ model: process.env.GEMINI_MODEL || "gemini-2.5-flash", contents: prompt });
    return response.text?.trim() || null;
  }
  if (!process.env.OPENAI_API_KEY) return null;
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  const response = await client.responses.create({ model: process.env.OPENAI_MODEL || "gpt-4.1-mini", input: prompt });
  return response.output_text.trim();
}
