import { SYSTEM_PROMPT, buildUserPrompt } from "./system-prompt.js";
import { validateAnalysisShape } from "./validate.js";

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const TRANSIENT_STATUS = new Set([408, 429, 500, 502, 503, 504]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractText(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts || [];
  return parts
    .filter((part) => typeof part?.text === "string")
    .map((part) => part.text)
    .join("\n")
    .trim();
}

function cleanJsonText(text) {
  let cleaned = String(text || "").trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  // JSON mode should already return pure JSON. This fallback only trims accidental
  // leading/trailing prose if the provider ever violates that contract.
  if (!cleaned.startsWith("{") || !cleaned.endsWith("}")) {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) cleaned = cleaned.slice(start, end + 1);
  }
  return cleaned;
}

function formatApiError(payload, status, phase) {
  const error = payload?.error;
  const message = error?.message || `Gemini API retornou HTTP ${status}.`;
  const apiStatus = error?.status ? ` [${error.status}]` : "";
  const details = Array.isArray(error?.details) && error.details.length
    ? ` Detalhes: ${JSON.stringify(error.details)}`
    : "";
  return `${phase}: ${message}${apiStatus}${details}`;
}

async function callGenerateContent({ apiKey, model, body, phase, timeoutMs = 120000, maxAttempts = 5 }) {
  const url = `${API_BASE}/${encodeURIComponent(model)}:generateContent`;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    let response;
    let raw;

    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs)
      });
      raw = await response.text();
    } catch (error) {
      if (attempt < maxAttempts) {
        const delay = (1000 * (2 ** (attempt - 1))) + Math.floor(Math.random() * 500);
        console.warn(`[${phase}] Falha transitória de rede. Nova tentativa ${attempt + 1}/${maxAttempts} em ${delay}ms.`);
        await sleep(delay);
        continue;
      }
      throw new Error(`${phase}: falha de comunicação com a Gemini API.`);
    }

    let payload;
    try {
      payload = JSON.parse(raw);
    } catch {
      console.error(`[${phase}] Gemini raw response (não JSON):`, raw.slice(0, 5000));
      throw new Error(`${phase}: resposta inválida da Gemini API (${response.status}).`);
    }

    if (response.ok) return payload;

    console.error(`[${phase}] Gemini API error (tentativa ${attempt}/${maxAttempts}):`, JSON.stringify(payload, null, 2));

    if (TRANSIENT_STATUS.has(response.status) && attempt < maxAttempts) {
      const retryAfterSeconds = Number(response.headers.get("retry-after"));
      const baseDelay = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
        ? retryAfterSeconds * 1000
        : 1000 * (2 ** (attempt - 1));
      const delay = baseDelay + Math.floor(Math.random() * 500);
      console.warn(`[${phase}] Erro transitório HTTP ${response.status}. Nova tentativa ${attempt + 1}/${maxAttempts} em ${delay}ms.`);
      await sleep(delay);
      continue;
    }

    if (response.status === 503) {
      throw new Error(`${phase}: o provedor de IA está temporariamente sobrecarregado. Tente novamente em alguns minutos.`);
    }

    throw new Error(formatApiError(payload, response.status, phase));
  }

  throw new Error(`${phase}: não foi possível concluir a chamada à Gemini API.`);
}

function buildResearchPrompt(input) {
  return `
Realize a pesquisa factual para o Orvalia Business Scan v1.

EMPRESA: ${input.companyName}
SITE OFICIAL: ${input.websiteUrl}
SEGMENTO INFORMADO: ${input.segment}
CIDADE/REGIÃO: ${input.city}

OBJETIVO
Investigue o site oficial e evidências públicas relevantes na web. Produza um DOSSÊ DE EVIDÊNCIAS detalhado para uma segunda etapa analítica.

PESQUISE E REGISTRE EVIDÊNCIAS SOBRE:
1. Posicionamento: oferta, público, diferenciação, proposta de valor, consistência.
2. Site & UX: clareza inicial, arquitetura da informação, navegação, hierarquia textual e fricções verificáveis.
3. Conversão: CTA, contato, próximo passo, redução de objeções e captura de leads.
4. Autoridade & confiança: prova social, credenciais, cases, transparência institucional e reputação externa.
5. Descoberta digital: clareza semântica, conteúdo público, relevância local/setorial, estrutura de páginas e presença externa.
6. AI Readiness: clareza da entidade, estrutura semântica, profundidade informacional, FAQ/perguntas e evidências externas.

REGRAS
- Dê prioridade ao site oficial ${input.websiteUrl}.
- Use Google Search para complementar reputação, presença pública e contexto externo.
- Não confunda esta empresa com empresas de nome semelhante.
- Não invente métricas, avaliações, faturamento, tráfego, posição no Google ou Core Web Vitals.
- Quando algo não puder ser verificado, escreva explicitamente UNABLE_TO_VERIFY.
- Para cada evidência externa relevante, inclua a URL encontrada quando disponível.
- Não atribua Business Score e não faça cálculos.
- Não precisa retornar JSON nesta etapa.

Entregue um dossiê factual suficientemente detalhado para que outro passo do modelo aplique os 30 critérios da metodologia Orvalia.
`.trim();
}

const JSON_CONTRACT = `
RETORNE SOMENTE UM OBJETO JSON VÁLIDO, SEM MARKDOWN, COM ESTA ESTRUTURA EXATA:
{
  "company": {
    "name": "string",
    "website_url": "string",
    "segment": "string",
    "city": "string"
  },
  "analysis_meta": {
    "website_access_status": "FOUND|PARTIAL|UNABLE_TO_VERIFY",
    "external_search_status": "FOUND|PARTIAL|UNABLE_TO_VERIFY",
    "limitations": ["string"]
  },
  "executive_insight": "string",
  "pillars": [
    {
      "pillar_id": "positioning",
      "summary": "string",
      "criteria": [
        {"criterion_id":"offer_clarity","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"audience_need_clarity","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"differentiation","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"value_proposition","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"message_consistency","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null}
      ]
    },
    {
      "pillar_id": "site_ux",
      "summary": "string",
      "criteria": [
        {"criterion_id":"above_fold_clarity","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"information_architecture","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"navigation","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"legibility_hierarchy","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"perceived_experience","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null}
      ]
    },
    {
      "pillar_id": "conversion",
      "summary": "string",
      "criteria": [
        {"criterion_id":"primary_cta","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"contact_ease","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"offer_next_step","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"objection_reduction","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"capture_mechanisms","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null}
      ]
    },
    {
      "pillar_id": "authority",
      "summary": "string",
      "criteria": [
        {"criterion_id":"social_proof","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"credentials","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"cases_results","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"institutional_transparency","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"external_reputation","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null}
      ]
    },
    {
      "pillar_id": "discovery",
      "summary": "string",
      "criteria": [
        {"criterion_id":"semantic_clarity","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"indexable_content","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"local_sector_relevance","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"page_structure","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"external_presence","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null}
      ]
    },
    {
      "pillar_id": "ai_readiness",
      "summary": "string",
      "criteria": [
        {"criterion_id":"entity_clarity","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"semantic_structure","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"information_depth","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"qa_content","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null},
        {"criterion_id":"external_evidence","evidence_status":"FOUND|NOT_FOUND|UNABLE_TO_VERIFY","score":0,"evidence":"string","rationale":"string","source_type":"WEBSITE|GOOGLE_SEARCH|BOTH|NONE","source_url":null}
      ]
    }
  ],
  "problems": [
    {"title":"string","pillar_id":"positioning|site_ux|conversion|authority|discovery|ai_readiness","severity":"critical|high|medium|low","evidence_status":"FOUND|NOT_FOUND","evidence":"string","impact":"string","source_url":null,"priority_rank":1}
  ],
  "opportunities": [
    {"title":"string","pillar_id":"positioning|site_ux|conversion|authority|discovery|ai_readiness","potential":"high|medium|low","reason":"string","recommended_direction":"string","evidence":"string","source_url":null,"priority_rank":1}
  ]
}

REGRAS DO JSON:
- score deve ser inteiro de 0 a 100 quando evidence_status for FOUND ou NOT_FOUND.
- score deve ser null quando evidence_status for UNABLE_TO_VERIFY.
- source_url deve ser string com URL real quando houver fonte identificável; caso contrário, null.
- Retorne exatamente 6 pilares e exatamente os 5 criterion_id indicados em cada pilar.
- problems e opportunities podem conter de 0 a 15 itens; nunca invente itens apenas para preencher a lista.
- Não inclua campos extras.
`.trim();

async function researchCompany({ apiKey, model, input }) {
  const body = {
    systemInstruction: {
      parts: [{
        text: "Você é o pesquisador factual do Orvalia Business Scan. Colete evidências públicas verificáveis e diferencie claramente fato, ausência verificada e impossibilidade de verificação."
      }]
    },
    contents: [{
      role: "user",
      parts: [{ text: buildResearchPrompt(input) }]
    }],
    tools: [
      { googleSearch: {} },
      { urlContext: {} }
    ]
  };

  const payload = await callGenerateContent({
    apiKey,
    model,
    body,
    phase: "Pesquisa web"
  });

  const dossier = extractText(payload);
  if (!dossier) {
    console.error("[Pesquisa web] Resposta sem texto:", JSON.stringify(payload, null, 2));
    throw new Error("Pesquisa web: a Gemini não retornou o dossiê de evidências esperado.");
  }

  return dossier;
}

function buildStructurePrompt(input, dossier, previousError = "") {
  return `${buildUserPrompt(input)}\n\n` +
    `IMPORTANTE: a pesquisa pública já foi realizada em uma etapa anterior. ` +
    `Aplique agora a metodologia Orvalia exclusivamente aos dados informados e ao DOSSÊ DE EVIDÊNCIAS abaixo. ` +
    `Não tente acessar ferramentas nesta etapa. Se o dossiê não sustentar uma conclusão, use UNABLE_TO_VERIFY e score null.\n\n` +
    `${previousError ? `CORREÇÃO OBRIGATÓRIA DA TENTATIVA ANTERIOR: ${previousError}\n\n` : ""}` +
    `${JSON_CONTRACT}\n\n` +
    `--- DOSSÊ DE EVIDÊNCIAS ---\n${dossier}\n--- FIM DO DOSSÊ ---`;
}

async function generateStructuredJson({ apiKey, model, prompt }) {
  const body = {
    systemInstruction: {
      parts: [{ text: SYSTEM_PROMPT }]
    },
    contents: [{
      role: "user",
      parts: [{ text: prompt }]
    }],
    generationConfig: {
      // JSON mode only. Deliberately no responseSchema: exact semantic validation
      // is enforced by the Orvalia backend to avoid provider schema incompatibilities.
      responseMimeType: "application/json"
    }
  };

  const payload = await callGenerateContent({
    apiKey,
    model,
    body,
    phase: "Estruturação do diagnóstico"
  });

  const text = extractText(payload);
  if (!text) {
    console.error("[Estruturação] Resposta sem texto:", JSON.stringify(payload, null, 2));
    throw new Error("Estruturação do diagnóstico: a Gemini não retornou o JSON esperado.");
  }

  const cleaned = cleanJsonText(text);
  try {
    return JSON.parse(cleaned);
  } catch {
    console.error("[Estruturação] JSON inválido:", text.slice(0, 5000));
    throw new Error("JSON inválido retornado pelo modelo.");
  }
}

async function structureAnalysis({ apiKey, model, input, dossier }) {
  let lastError = "";

  // Two semantic attempts are enough for the MVP. We do not retry HTTP 400s;
  // this second pass is only for correcting model-produced JSON/shape.
  for (let semanticAttempt = 1; semanticAttempt <= 2; semanticAttempt += 1) {
    const prompt = buildStructurePrompt(input, dossier, lastError);

    try {
      const analysis = await generateStructuredJson({ apiKey, model, prompt });
      validateAnalysisShape(analysis);
      return analysis;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      // Provider/API errors should not be "repaired" by prompting again.
      if (/Gemini API|HTTP|INVALID_ARGUMENT|RESOURCE_EXHAUSTED|UNAVAILABLE|falha de comunicação|temporariamente sobrecarregado/i.test(message)) {
        throw error;
      }

      lastError = message;
      console.warn(`[Estruturação] Saída semântica inválida na tentativa ${semanticAttempt}/2: ${message}`);

      if (semanticAttempt === 2) {
        throw new Error(`Estruturação do diagnóstico: o modelo não conseguiu produzir o contrato JSON esperado após uma correção automática. ${message}`);
      }
    }
  }
}

export async function runBusinessScan(input) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY não configurada.");

  const model = process.env.GEMINI_MODEL || "gemini-3.6-flash";

  // MVP em 2 etapas:
  // 1) pesquisa factual com Search + URL Context;
  // 2) JSON mode sem responseSchema; o contrato é validado pelo backend Orvalia.
  const dossier = await researchCompany({ apiKey, model, input });
  return structureAnalysis({ apiKey, model, input, dossier });
}
