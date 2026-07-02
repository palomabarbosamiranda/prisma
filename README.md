# PRISMA · Dashboard de Engajamento

Dashboard de análise de engajamento de redes sociais com uma assistente de IA
para gerar campanhas e estimar conversão/cliques em tempo real.

## Como rodar

Abra o `index.html` no navegador (ou sirva localmente):

```bash
python3 -m http.server 5500
# acesse http://localhost:5500
```

## Publicar na Vercel (chave escondida, sem digitar nada)

A chave **nunca fica no repositório**. Ela é guardada numa variável de ambiente
na Vercel, e o site conversa com a IA através de `api/chat.js` (proxy).

Passo a passo:

1. Suba este projeto para um repositório no **GitHub**.
2. Entre em https://vercel.com com a conta do GitHub → **Add New → Project**.
3. Selecione este repositório e clique em **Import** (não precisa configurar build — é estático + função).
4. Em **Environment Variables**, adicione:
   - Nome: `GROQ_API_KEY`
   - Valor: sua chave da Groq (https://console.groq.com/keys)
5. Clique em **Deploy**. Pronto — a URL pública já funciona, com a chave escondida.

> Se trocar a chave depois, atualize a variável na Vercel e faça **Redeploy**.
> Projeto temporário: **exclua a chave na Groq** após a apresentação.

## Testar localmente

Como o proxy (`/api/chat`) só existe na Vercel, para testar na sua máquina:

- **Opção A** — rode com a CLI da Vercel (usa o proxy de verdade):
  ```bash
  npm i -g vercel
  vercel dev
  ```
- **Opção B** — sem proxy: em `js/config.js` mude `useProxy` para `false`,
  abra o `index.html`, clique em **Configurar API** e cole a chave
  (fica só no seu navegador). Volte para `true` antes de publicar.

## Estrutura

```
PRISMA/
├── index.html
├── css/style.css
├── img/           (logo + favicon)
└── js/
    ├── config.js      (modelos + persona; sem chaves)
    ├── data.js        (métricas mock)
    ├── dashboard.js   (KPIs, gráficos, donut, tabela)
    └── assistant.js   (IA em streaming + estimativa + modal de chave)
```
