/* ============================================================
   DATA — métricas mock (substitua depois pela API real do
   Instagram / planilha / banco de dados)
   ============================================================ */

const PRISMA_DATA = {
  // totais por período (chave = nº de dias)
  metrics: {
    7:  { likes: 184200, comments: 9120,  shares: 14300, linkClicks: 21800, conversions: 1530 },
    30: { likes: 742500, comments: 38800, shares: 61200, linkClicks: 92400, conversions: 6210 },
    90: { likes: 2103000, comments: 110400, shares: 175600, linkClicks: 268900, conversions: 17840 },
  },

  // variação % vs. período anterior (para os deltas dos cards)
  deltas: {
    7:  { likes: 4.2,  comments: 2.1,  shares: 6.8,  linkClicks: 9.1,  conversions: 3.4 },
    30: { likes: 6.5,  comments: 3.9,  shares: 8.2,  linkClicks: 12.7, conversions: 5.1 },
    90: { likes: 11.0, comments: 7.4,  shares: 10.5, linkClicks: 18.3, conversions: 9.2 },
  },

  // série temporal para o gráfico de linha (cliques x conversões)
  trend: {
    labels: ["Sem 1", "Sem 2", "Sem 3", "Sem 4"],
    linkClicks: [19800, 22100, 24300, 26200],
    conversions: [1320, 1480, 1610, 1800],
  },

  // conversão por formato (gráfico de barras)
  formats: {
    labels: ["Reels", "Carrossel", "Stories", "Post estático"],
    conversionRate: [8.4, 6.7, 5.1, 3.2], // %
  },

  // conversões absolutas por formato (gráfico donut)
  conversionsByFormat: {
    labels: ["Reels", "Carrossel", "Stories", "Post estático"],
    data: [2480, 1760, 1210, 760],
  },

  // últimos posts publicados (tabela)
  recentPosts: [
    { tema: "Como começar a investir com R$50", formato: "Reels",     clicks: 8420, conv: 712, status: "publicado" },
    { tema: "Entenda seu score de crédito",      formato: "Carrossel", clicks: 5310, conv: 388, status: "publicado" },
    { tema: "Reserva de emergência em 4 passos", formato: "Reels",     clicks: 6980, conv: 540, status: "teste" },
    { tema: "Mitos sobre cartão de crédito",     formato: "Stories",   clicks: 3120, conv: 161, status: "publicado" },
    { tema: "Planejamento financeiro 2026",      formato: "Post",      clicks: 1540, conv: 49,  status: "rascunho" },
  ],
};

/* taxa de conversão = conversões / cliques no link
   engajamento = (likes + comments + shares) / alcance estimado  */
function computeDerived(m) {
  const conversionRate = (m.conversions / m.linkClicks) * 100;
  const reachEstimate = m.likes * 8; // estimativa simples de alcance
  const engagement = ((m.likes + m.comments + m.shares) / reachEstimate) * 100;
  return { conversionRate, engagement };
}
