/* ============================================================
   PROXY SERVERLESS (Vercel Edge) — esconde a chave de API
   ------------------------------------------------------------
   O front-end chama /api/chat. Esta função adiciona a chave
   (guardada na variável de ambiente GROQ_API_KEY do Vercel,
   NUNCA no repositório) e encaminha para a Groq.

   Suporta streaming (chat) e modo JSON (estimativa).
   ============================================================ */

export const config = { runtime: "edge" };

const MODEL = "llama-3.3-70b-versatile";

export default async function handler(req) {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  const key = process.env.GROQ_API_KEY;
  if (!key) {
    return new Response(JSON.stringify({ error: "GROQ_API_KEY não configurada no servidor" }), {
      status: 500, headers: { "Content-Type": "application/json" },
    });
  }

  let payload;
  try {
    payload = await req.json();
  } catch {
    return new Response("Bad request", { status: 400 });
  }

  const { messages, json } = payload || {};
  if (!Array.isArray(messages)) {
    return new Response("messages obrigatório", { status: 400 });
  }

  const body = {
    model: MODEL,
    messages,
    stream: !json,
    ...(json ? { response_format: { type: "json_object" } } : {}),
  };

  const groqRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
  });

  // repassa a resposta da Groq (stream SSE ou JSON) direto para o navegador
  return new Response(groqRes.body, {
    status: groqRes.status,
    headers: {
      "Content-Type": json ? "application/json" : "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
