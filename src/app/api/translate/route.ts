import { NextRequest, NextResponse } from "next/server";
import { getTranslationLanguagePair } from "../../../lib/translation-language-pair.mjs";

export const runtime = "nodejs";
export const maxDuration = 60;
const MODEL = process.env.NVIDIA_TRANSLATION_MODEL || "nvidia/riva-translate-4b-instruct-v2";

async function openNvidiaStream(text: string, languagePair: string) {
 const apiKey = process.env.NVIDIA_API_KEY;
 if (!apiKey) throw new Error("Falta configurar NVIDIA_API_KEY en las variables de entorno del servidor.");
 const upstream = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
  method: "POST",
  headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
  body: JSON.stringify({
   model: MODEL,
   messages: [{ role: "system", content: languagePair }, { role: "user", content: text }],
   temperature: 0,
   top_p: 0.9,
   max_tokens: 1200,
   stream: true
  }),
  cache: "no-store"
 });
 if (!upstream.ok) {
  const payload = await upstream.json().catch(() => ({}));
  throw new Error(payload?.detail || payload?.error?.message || "NVIDIA no pudo completar la traducción.");
 }
 if (!upstream.body) throw new Error("NVIDIA no devolvió un flujo de respuesta.");
 return upstream.body;
}

async function collectNvidiaText(text: string, languagePair: string) {
 const body = await openNvidiaStream(text, languagePair);
 const reader = body.getReader();
 const decoder = new TextDecoder();
 let buffer = "";
 let result = "";
 while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += decoder.decode(value, { stream: true });
  const lines = buffer.split("\n");
  buffer = lines.pop() || "";
  for (const line of lines) {
   if (!line.startsWith("data:")) continue;
   const data = line.slice(5).trim();
   if (!data || data === "[DONE]") continue;
   try {
    const event = JSON.parse(data);
    const piece = event?.choices?.[0]?.delta?.content;
    if (typeof piece === "string") result += piece;
   } catch { /* Ignore incomplete provider events. */ }
  }
 }
 buffer += decoder.decode();
 if (buffer.startsWith("data:")) {
  const data = buffer.slice(5).trim();
  if (data && data !== "[DONE]") {
   try {
    const event = JSON.parse(data);
    const piece = event?.choices?.[0]?.delta?.content;
    if (typeof piece === "string") result += piece;
   } catch { /* Ignore incomplete final event. */ }
  }
 }
 return result.trim();
}

export async function POST(request: NextRequest) {
 try {
  if (!process.env.NVIDIA_API_KEY) return NextResponse.json({ error: "Falta configurar NVIDIA_API_KEY en las variables de entorno del servidor." }, { status: 503 });
  const body = await request.json();
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const direction = body.direction === "fr-es" ? "fr-es" : "es-fr";
  if (!text) return NextResponse.json({ error: "Escribe un texto para traducir." }, { status: 400 });
  if (text.length > 5000) return NextResponse.json({ error: "Máximo 5.000 caracteres." }, { status: 413 });

  const started = performance.now();
  const [firstPair, secondPair] = getTranslationLanguagePair(direction).split(">");
  // Riva v2 documents Spanish<->English and English<->French pairs, but not a direct Spanish<->French pair.
  // Use English only as an internal pivot; it is never returned to the browser.
  const pivotText = await collectNvidiaText(text, firstPair);
  if (!pivotText) throw new Error("La primera etapa de traducción devolvió un resultado vacío.");
  const finalBody = await openNvidiaStream(pivotText, secondPair);
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = finalBody.getReader();
  let buffer = "";
  const stream = new ReadableStream({
   async pull(controller) {
    const emitLine = (line: string) => {
     if (!line.startsWith("data:")) return;
     const data = line.slice(5).trim();
     if (!data || data === "[DONE]") return;
     try {
      const event = JSON.parse(data);
      const piece = event?.choices?.[0]?.delta?.content;
      if (typeof piece === "string" && piece) controller.enqueue(encoder.encode(piece));
     } catch { /* Ignore malformed provider events. */ }
    };
    try {
     const { value, done } = await reader.read();
     if (done) {
      buffer += decoder.decode();
      if (buffer.trim()) emitLine(buffer.trim());
      controller.close();
      return;
     }
     buffer += decoder.decode(value, { stream: true });
     const lines = buffer.split("\n");
     buffer = lines.pop() || "";
     for (const line of lines) emitLine(line.trimEnd());
    } catch (error) { controller.error(error); }
   },
   cancel() { void reader.cancel(); }
  });
  return new Response(stream, {
   headers: {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Content-Type-Options": "nosniff",
    "Server-Timing": `nvidia-pivot;dur=${(performance.now() - started).toFixed(1)}`
   }
  });
 } catch (error) {
  const message = error instanceof Error ? error.message : "No fue posible conectar con el servicio de traducción.";
  return NextResponse.json({ error: message }, { status: 500 });
 }
}
