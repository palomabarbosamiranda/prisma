/* ============================================================
   ASSISTANT — IA em tempo real (streaming) + estimativa visual
   ============================================================ */

const chatEl       = document.getElementById("chat");
const promptInput  = document.getElementById("promptInput");
const sendBtn      = document.getElementById("sendBtn");
const estimateBtn  = document.getElementById("estimateBtn");
const apiBadge     = document.getElementById("apiBadge");
const estimatePanel = document.getElementById("estimatePanel");

let history = [];        // [{role:'user'|'ai', text}]
let lastAiAnswer = "";   // última resposta de campanha (base p/ estimativa)
let estConvChart, estClickChart;

/* ---------------- Markdown -> HTML (leve e seguro) ---------------- */
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function mdToHtml(t) {
  let h = escapeHtml(t || "");
  h = h.replace(/^######\s?(.*)$/gm, "<h6>$1</h6>")
       .replace(/^#{1,5}\s?(.*)$/gm, "<strong>$1</strong>");      // títulos -> negrito
  h = h.replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>");      // **negrito**
  h = h.replace(/\*([^*\n]+?)\*/g, "<em>$1</em>");                // *itálico*
  h = h.replace(/`([^`]+?)`/g, "<code>$1</code>");               // `código`
  h = h.replace(/^\s*[-•]\s+(.*)$/gm, "<li>$1</li>");            // - listas
  h = h.replace(/(<li>[\s\S]*?<\/li>)/g, "<ul>$1</ul>");
  h = h.replace(/<\/ul>\s*<ul>/g, "");
  h = h.replace(/\n/g, "<br>");
  h = h.replace(/<br>\s*(<\/?(ul|li|h6)>)/g, "$1");              // limpa quebras extras
  return h;
}

/* ---------------- UI helpers ---------------- */
function addMsg(role, text) {
  const div = document.createElement("div");
  div.className = `msg ${role}`;
  div.textContent = text;
  chatEl.appendChild(div);
  chatEl.scrollTop = chatEl.scrollHeight;
  return div;
}

function metricsContext() {
  const c = window.PRISMA_CURRENT;
  if (!c) return "";
  return `\n\n[CONTEXTO DO DASHBOARD — últimos ${c.days} dias]
Curtidas: ${c.likes}, Comentários: ${c.comments}, Compartilhamentos: ${c.shares},
Cliques no link: ${c.linkClicks}, Conversões: ${c.conversions},
Taxa de conversão atual: ${c.conversionRate.toFixed(2)}%, Engajamento: ${c.engagement.toFixed(2)}%.
Conversão histórica por formato: Reels 8,4% | Carrossel 6,7% | Stories 5,1% | Estático 3,2%.`;
}

function setBusy(b) {
  sendBtn.disabled = b; estimateBtn.disabled = b;
  sendBtn.textContent = b ? "Gerando…" : "Enviar";
}

/* ---------------- Provedores: STREAMING ---------------- */
async function streamGroq(messages, onToken) {
  const { model } = PRISMA_CONFIG.groq;
  const apiKey = PRISMA_CONFIG.apiKey;
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model, stream: true,
      messages: [
        { role: "system", content: PRISMA_CONFIG.systemPrompt },
        ...messages.map((m) => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text })),
      ],
    }),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${await res.text()}`);
  return readSSE(res, (json) => json.choices?.[0]?.delta?.content, onToken);
}

async function streamGemini(messages, onToken) {
  const { model } = PRISMA_CONFIG.gemini;
  const apiKey = PRISMA_CONFIG.apiKey;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: PRISMA_CONFIG.systemPrompt }] },
      contents: messages.map((m) => ({ role: m.role === "ai" ? "model" : "user", parts: [{ text: m.text }] })),
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);
  return readSSE(res, (json) => json.candidates?.[0]?.content?.parts?.[0]?.text, onToken);
}

/* lê um stream SSE genérico, extrai tokens e chama onToken(textoAcumulado) */
async function readSSE(res, pick, onToken) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "", full = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice(5).trim();
      if (!payload || payload === "[DONE]") continue;
      try {
        const piece = pick(JSON.parse(payload));
        if (piece) { full += piece; onToken(full); }
      } catch (_) { /* chunk parcial, ignora */ }
    }
  }
  return full;
}

/* monta as mensagens no formato Groq (system + histórico) para o proxy */
function buildGroqMessages(messages) {
  return [
    { role: "system", content: PRISMA_CONFIG.systemPrompt },
    ...messages.map((m) => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text })),
  ];
}

async function streamProxy(messages, onToken) {
  const res = await fetch(PRISMA_CONFIG.proxyUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: buildGroqMessages(messages) }),
  });
  if (!res.ok) throw new Error(`Proxy ${res.status}: ${await res.text()}`);
  return readSSE(res, (json) => json.choices?.[0]?.delta?.content, onToken);
}

function streamAI(messages, onToken) {
  if (PRISMA_CONFIG.useProxy) return streamProxy(messages, onToken);
  return PRISMA_CONFIG.provider === "gemini"
    ? streamGemini(messages, onToken)
    : streamGroq(messages, onToken);
}

/* ---------------- Provedores: JSON (estimativa) ---------------- */
async function jsonGroq(messages) {
  const { model } = PRISMA_CONFIG.groq;
  const apiKey = PRISMA_CONFIG.apiKey;
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model, response_format: { type: "json_object" },
      messages: [
        { role: "system", content: PRISMA_CONFIG.systemPrompt },
        ...messages.map((m) => ({ role: m.role === "ai" ? "assistant" : "user", content: m.text })),
      ],
    }),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${await res.text()}`);
  return (await res.json()).choices?.[0]?.message?.content || "{}";
}

async function jsonGemini(messages) {
  const { model } = PRISMA_CONFIG.gemini;
  const apiKey = PRISMA_CONFIG.apiKey;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: PRISMA_CONFIG.systemPrompt }] },
      contents: messages.map((m) => ({ role: m.role === "ai" ? "model" : "user", parts: [{ text: m.text }] })),
      generationConfig: { responseMimeType: "application/json" },
    }),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);
  return (await res.json()).candidates?.[0]?.content?.parts?.[0]?.text || "{}";
}

async function jsonProxy(messages) {
  const res = await fetch(PRISMA_CONFIG.proxyUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: buildGroqMessages(messages), json: true }),
  });
  if (!res.ok) throw new Error(`Proxy ${res.status}: ${await res.text()}`);
  return (await res.json()).choices?.[0]?.message?.content || "{}";
}

function jsonAI(messages) {
  if (PRISMA_CONFIG.useProxy) return jsonProxy(messages);
  return PRISMA_CONFIG.provider === "gemini" ? jsonGemini(messages) : jsonGroq(messages);
}

/* extrai o primeiro objeto JSON de um texto (caso venha com cercas ```) */
function extractJSON(str) {
  const a = str.indexOf("{"), b = str.lastIndexOf("}");
  if (a === -1 || b === -1) throw new Error("Sem JSON na resposta");
  return JSON.parse(str.slice(a, b + 1));
}

/* ---------------- Fluxo de chat (streaming) ---------------- */
async function sendPrompt(rawText, { withContext = true } = {}) {
  const text = rawText.trim();
  if (!text) return;
  if (needsLocalKey()) { openKeyModal(); return; }

  addMsg("user", text);
  history.push({ role: "user", text: withContext ? text + metricsContext() : text });

  const bubble = addMsg("ai", "");
  bubble.innerHTML = '<span class="cursor"></span>';
  setBusy(true);

  try {
    const answer = await streamAI(history, (sofar) => {
      bubble.innerHTML = mdToHtml(sofar);
      chatEl.scrollTop = chatEl.scrollHeight;
    });
    bubble.innerHTML = mdToHtml(answer) || "(sem resposta)";
    history.push({ role: "ai", text: answer });
    lastAiAnswer = answer;
  } catch (err) {
    bubble.className = "msg system";
    bubble.textContent = "Erro ao chamar a IA: " + err.message + "\nVerifique a chave em js/config.js.";
  } finally {
    setBusy(false);
  }
}

/* ---------------- Estimativa com gráficos ---------------- */
async function requestEstimate() {
  if (needsLocalKey()) { openKeyModal(); return; }
  if (!lastAiAnswer) {
    addMsg("system", "Gere uma campanha primeiro — depois clico a estimativa sobre ela.");
    return;
  }
  const c = window.PRISMA_CURRENT;
  const instruction =
`Com base na campanha que você sugeriu e nas métricas atuais do dashboard, gere uma ESTIMATIVA.
Responda APENAS com um objeto JSON neste formato (números, sem texto fora do JSON):
{
  "campanha": "nome curto da campanha",
  "formatoRecomendado": "Reels|Carrossel|Stories|Post estático",
  "taxaConversao": { "min": number, "esperado": number, "max": number },   // em %, ex 6.5
  "cliquesLink":   { "min": number, "esperado": number, "max": number },   // cliques no link p/ baixar o app
  "conversoesEstimadas": { "min": number, "esperado": number, "max": number },
  "justificativa": "1-2 frases curtas"
}
Considere a base atual: ${c.linkClicks} cliques e taxa de conversão de ${c.conversionRate.toFixed(2)}%.`;

  const msg = addMsg("ai", "");
  msg.innerHTML = 'Calculando estimativa… <span class="cursor"></span>';
  setBusy(true);

  try {
    const raw = await jsonAI([...history, { role: "user", text: instruction }]);
    const data = extractJSON(raw);
    renderEstimate(data);
    msg.innerHTML =
      `Estimativa pronta para <strong>${data.campanha || "a campanha"}</strong> ` +
      `(${data.formatoRecomendado || "—"}): taxa esperada <strong>${num(data.taxaConversao?.esperado)}%</strong>, ` +
      `cerca de <strong>${fmtInt(data.cliquesLink?.esperado || 0)}</strong> cliques no link. Veja os gráficos abaixo.`;
  } catch (err) {
    msg.className = "msg system";
    msg.textContent = "Não consegui montar a estimativa: " + err.message;
  } finally {
    setBusy(false);
  }
}

const num = (n) => (n == null ? "—" : Number(n).toFixed(1).replace(".", ","));

function rangeCard(label, obj, suffix = "", accent = false) {
  return `<div class="est-card ${accent ? "accent" : ""}">
    <div class="label">${label}</div>
    <div class="value">${suffix === "%" ? num(obj?.esperado) + "%" : fmtInt(obj?.esperado || 0)}</div>
    <div class="range">faixa: ${suffix === "%" ? num(obj?.min) + "%" : fmtInt(obj?.min || 0)} – ${suffix === "%" ? num(obj?.max) + "%" : fmtInt(obj?.max || 0)}</div>
  </div>`;
}

function renderEstimate(d) {
  const c = window.PRISMA_CURRENT;
  estimatePanel.hidden = false;
  document.getElementById("estimateMeta").textContent =
    `${d.formatoRecomendado || "—"} · projeção`;

  document.getElementById("estimateCards").innerHTML =
    rangeCard("Taxa de conversão", d.taxaConversao, "%", true) +
    rangeCard("Cliques no link", d.cliquesLink) +
    rangeCard("Conversões", d.conversoesEstimadas, "", true);

  document.getElementById("estimateNote").textContent =
    (d.justificativa || "") + "  (Projeção — não é resultado garantido.)";

  // Gráfico 1 — taxa de conversão: Atual vs Mín/Esperado/Máx
  if (estConvChart) estConvChart.destroy();
  estConvChart = new Chart(document.getElementById("estConvChart"), {
    type: "bar",
    data: {
      labels: ["Atual", "Mín", "Esperado", "Máx"],
      datasets: [{
        data: [c.conversionRate, d.taxaConversao?.min, d.taxaConversao?.esperado, d.taxaConversao?.max],
        backgroundColor: ["#5b6270", "#e08a8d", "#e5484d", "#f0726f"], borderRadius: 6,
      }],
    },
    options: barOpts("%"),
  });

  // Gráfico 2 — cliques no link: Atual vs Mín/Esperado/Máx
  if (estClickChart) estClickChart.destroy();
  estClickChart = new Chart(document.getElementById("estClickChart"), {
    type: "bar",
    data: {
      labels: ["Atual", "Mín", "Esperado", "Máx"],
      datasets: [{
        data: [c.linkClicks, d.cliquesLink?.min, d.cliquesLink?.esperado, d.cliquesLink?.max],
        backgroundColor: ["#5b6270", "#e08a8d", "#e5484d", "#f0726f"], borderRadius: 6,
      }],
    },
    options: barOpts(),
  });

  estimatePanel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function barOpts(suffix = "") {
  const GRID = "rgba(255,255,255,.06)", TICK = "#8b93a7";
  return {
    responsive: true,
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (ctx) => ` ${num(ctx.parsed.y)}${suffix}` } },
    },
    scales: {
      x: { grid: { color: GRID }, ticks: { color: TICK } },
      y: { grid: { color: GRID }, ticks: { color: TICK, callback: (v) => v + suffix } },
    },
  };
}

/* ---------------- Eventos ---------------- */
sendBtn.addEventListener("click", () => {
  const v = promptInput.value;
  promptInput.value = "";
  sendPrompt(v);
});
promptInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendBtn.click(); }
});
estimateBtn.addEventListener("click", requestEstimate);

/* ---------------- Status da API ---------------- */
function checkApiStatus() {
  apiBadge.classList.remove("ok", "err");
  if (PRISMA_CONFIG.useProxy) {
    apiBadge.textContent = "conectado (servidor seguro)";
    apiBadge.classList.add("ok");
    return;
  }
  if (!PRISMA_CONFIG.hasKey()) {
    apiBadge.textContent = "sem chave — clique em Configurar API";
    apiBadge.classList.add("err");
  } else {
    apiBadge.textContent = `conectado via ${PRISMA_CONFIG.provider}`;
    apiBadge.classList.add("ok");
  }
}

/* precisa de chave no navegador? só quando NÃO usa o proxy */
function needsLocalKey() {
  return !PRISMA_CONFIG.useProxy && !PRISMA_CONFIG.hasKey();
}

/* ---------------- Modal de configuração da chave ---------------- */
const keyModal    = document.getElementById("keyModal");
const cfgProvider = document.getElementById("cfgProvider");
const cfgKey      = document.getElementById("cfgKey");

function openKeyModal() {
  cfgProvider.value = PRISMA_CONFIG.provider;
  cfgKey.value = PRISMA_CONFIG.apiKey;
  keyModal.hidden = false;
}
function closeKeyModal() { keyModal.hidden = true; }

document.getElementById("openConfigBtn").addEventListener("click", openKeyModal);
document.getElementById("cfgCancel").addEventListener("click", closeKeyModal);
document.getElementById("cfgSave").addEventListener("click", () => {
  PRISMA_CONFIG.provider = cfgProvider.value;
  PRISMA_CONFIG.apiKey = cfgKey.value.trim();
  closeKeyModal();
  checkApiStatus();
});
keyModal.addEventListener("click", (e) => { if (e.target === keyModal) closeKeyModal(); });

document.addEventListener("DOMContentLoaded", () => {
  checkApiStatus();
  addMsg("system", 'Escreva seu prompt e clique em Enviar. Depois use "Estimar conversão" para ver os gráficos.');
  // no modo proxy a chave fica no servidor: esconde o botão e não abre o modal
  if (PRISMA_CONFIG.useProxy) {
    document.getElementById("openConfigBtn").style.display = "none";
  } else if (needsLocalKey()) {
    openKeyModal();
  }
});
