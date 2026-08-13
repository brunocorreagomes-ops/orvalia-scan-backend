# Orvalia Business Scan v1 — MVP

MVP funcional do **Orvalia Business Scan**, implementado como produto de entrada da consultoria Orvalia.

## O que já está implementado

- Landing page e formulário de captura.
- Endpoint `POST /api/business-scan`.
- Gemini Interactions API via REST oficial (sem SDK/dependências externas).
- Modelo padrão: `gemini-3.6-flash`.
- URL Context + Google Search.
- Structured Output com JSON Schema.
- Metodologia Orvalia com 6 pilares e 30 critérios.
- Validação semântica dos critérios por pilar.
- Regra `FOUND / NOT_FOUND / UNABLE_TO_VERIFY`.
- Cálculo do score no backend.
- Renormalização de pesos quando um critério não pode ser verificado.
- Resultado gratuito com top 3 riscos + top 3 oportunidades.
- Conteúdo pago não é enviado ao navegador.
- Captura de leads em `data/leads.jsonl`.

## Rodar localmente

Requisitos: Node.js 20.6+ e uma chave da Gemini API. O MVP não possui dependências npm externas.

```bash
cp .env.example .env
```

Edite `.env`:

```env
GEMINI_API_KEY=SUA_CHAVE
PORT=3000
GEMINI_MODEL=gemini-3.6-flash
```

Depois:

```bash
npm run dev
```

Abra:

```text
http://localhost:3000
```

## Teste do cálculo

```bash
npm test
```

O teste não chama a Gemini; valida a estrutura dos 30 critérios e o cálculo matemático.

## Endpoint

`POST /api/business-scan`

Payload:

```json
{
  "companyName": "Empresa Exemplo",
  "websiteUrl": "https://empresa.com.br",
  "segment": "Consultoria",
  "city": "Indaiatuba, SP",
  "contactName": "Bruno",
  "email": "bruno@empresa.com.br",
  "whatsapp": "(19) 99999-9999"
}
```

## Arquivos principais

- `src/system-prompt.js` — System Prompt oficial.
- `src/schema.js` — contrato JSON enviado à Gemini.
- `src/methodology.js` — pesos imutáveis da metodologia v1.
- `src/validate.js` — validação semântica da resposta.
- `src/score.js` — cálculo Orvalia.
- `src/gemini.js` — chamada da Interactions API.
- `server.js` — API e captura de lead.
- `public/` — interface do produto.

## Limite deliberado do MVP

O arquivo `data/leads.jsonl` é suficiente para rodar o MVP em uma máquina/VPS com disco persistente. Plataformas serverless podem apagar arquivos locais entre execuções. Não foi adicionada uma base externa porque isso está fora do escopo fechado do MVP.

O CTA do diagnóstico completo abre o WhatsApp do Bruno (`5511978959567`) com uma mensagem pré-preenchida contendo o score e o maior gap encontrado. Troque o número em `public/app.js` (constante `whatsappNumber`) e em `public/index.html` (links `nav-cta` e `footer-cta`) caso necessário.
