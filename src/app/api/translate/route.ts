import { NextRequest, NextResponse } from "next/server";
import { getTranslationLanguagePair } from "../../../lib/translation-language-pair.mjs";
export const runtime = "nodejs";
export const maxDuration = 60;
const MODEL = process.env.NVIDIA_TRANSLATION_MODEL || "nvidia/riva-translate-4b-instruct-v2";

export async function POST(request: NextRequest) {
 try {
  const apiKey = process.env.NVIDIA_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Falta configurar NVIDIA_API_KEY en las variables de entorno del servidor." }, { status: 503 });
  const body = await request.json();
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const direction = getTranslationLanguagePair(body.direction === "fr-es" ? "fr-es" : "es-fr");
  if (!text) return NextResponse.json({ error: "Escribe un texto para traducir." }, { status: 400 });
  if (text.length > 5000) return NextResponse.json({ error: "Máximo 5.000 caracteres." }, { status: 413 });

  const upstreamStarted = performance.now();
  const upstream = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
   method: "POST",
   headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
   body: JSON.stringify({
    model: MODEL,
    messages: [{ role: "system", content: direction }, { role: "user", content: text }],
    temperature: 0,
    top_p: 0.9,
    max_tokens: 1200,
    stream: true
   }),
   cache: "no-store"
  });

  if (!upstream.ok) {
   const payload = await upstream.json().catch(() => ({}));
   return NextResponse.json({ error: payload?.detail || payload?.error?.message || "NVIDIA no pudo completar la traducción." }, { status: upstream.status });
  }
  if (!upstream.body) return NextResponse.json({ error: "NVIDIA no devolvió un flujo de respuesta." }, { status: 502 });

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = upstream.body.getReader();
  let sseBuffer = "";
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
     } catch { /* Malformed provider event; ignore without breaking the stream. */ }
    };
    try {
     const { value, done } = await reader.read();
     if (done) {
      sseBuffer += decoder.decode();
      if (sseBuffer.trim()) emitLine(sseBuffer.trim());
      controller.close();
      return;
     }
     sseBuffer += decoder.decode(value, { stream: true });
     const lines = sseBuffer.split("\n");
     sseBuffer = lines.pop() || "";
     for (const line of lines) emitLine(line.trimEnd());
    } catch (error) {
     controller.error(error);
    }
   },
   cancel() { reader.cancel(); }
  });
  return new Response(stream, {
   headers: {
    "Content-Type": "text/plain; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    "X-Content-Type-Options": "nosniff",
    "Server-Timing": `nvidia-ttfb;dur=${(performance.now() - upstreamStarted).toFixed(1)}`
   }
  });
 } catch {
  return NextResponse.json({ error: "No fue posible conectar con el servicio de traducción." }, { status: 500 });
 }
}
