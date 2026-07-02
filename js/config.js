/* ============================================================
   CONFIG — PRISMA
   ------------------------------------------------------------
   A CHAVE DE API NÃO FICA MAIS NESTE ARQUIVO.
   Ela é digitada no próprio site (botão "Configurar API") e
   guardada apenas no navegador do usuário (localStorage).
   Assim este arquivo pode ir para um repositório público com
   segurança — nenhuma chave é exposta.

   Onde pegar uma chave gratuita:
   - Groq   : https://console.groq.com/keys
   - Gemini : https://aistudio.google.com/app/apikey
   ============================================================ */

const PRISMA_CONFIG = {
  /* PROXY: quando true, o site chama /api/chat (Vercel) e a chave
     fica escondida no servidor — não é preciso digitar nada.
     Deixe true para publicar na Vercel.
     Para testar LOCALMENTE sem o proxy, mude para false e use o
     botão "Configurar API" (a chave fica só no seu navegador). */
  useProxy: true,
  proxyUrl: "/api/chat",

  // modelos por provedor (não são segredo)
  groq:   { model: "llama-3.3-70b-versatile" },
  gemini: { model: "gemini-2.0-flash" },

  // provedor ativo — persistido no navegador
  get provider() { return localStorage.getItem("prisma_provider") || "groq"; },
  set provider(v) { localStorage.setItem("prisma_provider", v); },

  // chave de API — persistida SÓ no navegador (nunca no repositório)
  get apiKey() { return localStorage.getItem("prisma_key") || ""; },
  set apiKey(v) { localStorage.setItem("prisma_key", v); },

  hasKey() { return this.apiKey.trim().length > 0; },

  // Persona/instrução base da assistente
  systemPrompt: `Você é a assistente de marketing da PRISMA, especialista em
conteúdo educativo financeiro e conversão de seguidores em usuários ativos do app.
O cliente é o Nubank. Responda sempre em português do Brasil, de forma objetiva e
acionável. Quando pedirem uma campanha, entregue: TEMA, FORMATO recomendado
(reels/carrossel/stories), CHAMADA PARA AÇÃO (legenda) e por quê. Quando pedirem
estimativa, dê números aproximados de taxa de conversão e cliques no link com
justificativa, deixando claro que são projeções.`,
};
