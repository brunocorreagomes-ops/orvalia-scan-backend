import { validateAnalysisShape } from "./src/validate.js";
import { calculateScores } from "./src/score.js";
import { ORVALIA_METHOD_V1 } from "./src/methodology.js";

const pillars = Object.entries(ORVALIA_METHOD_V1).map(([pillarId, config]) => ({
  pillar_id: pillarId,
  summary: "Teste",
  criteria: Object.keys(config.criteria).map((criterionId, index) => ({
    criterion_id: criterionId,
    evidence_status: index === 4 && pillarId === "ai_readiness" ? "UNABLE_TO_VERIFY" : "FOUND",
    score: index === 4 && pillarId === "ai_readiness" ? null : 70,
    evidence: "Evidência de teste",
    rationale: "Racional de teste",
    source_type: "WEBSITE",
    source_url: "https://example.com"
  }))
}));

const analysis = {
  company: { name: "Teste", website_url: "https://example.com", segment: "Teste", city: "Teste" },
  analysis_meta: { website_access_status: "FOUND", external_search_status: "FOUND", limitations: [] },
  executive_insight: "Teste",
  pillars,
  problems: Array.from({ length: 3 }, (_, index) => ({
    title: `P${index + 1}`,
    pillar_id: "conversion",
    severity: "high",
    evidence_status: "FOUND",
    evidence: "Teste",
    impact: "Teste",
    source_url: "https://example.com",
    priority_rank: index + 1
  })),
  opportunities: Array.from({ length: 3 }, (_, index) => ({
    title: `O${index + 1}`,
    pillar_id: "conversion",
    potential: "high",
    reason: "Teste",
    recommended_direction: "Teste",
    evidence: "Teste",
    source_url: "https://example.com",
    priority_rank: index + 1
  }))
};

validateAnalysisShape(analysis);
const scores = calculateScores(analysis);
if (scores.businessScore !== 70) throw new Error(`Score esperado 70, recebido ${scores.businessScore}`);
console.log("OK — validação e cálculo de score passaram.");
