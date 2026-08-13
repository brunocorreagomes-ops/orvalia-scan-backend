import { ORVALIA_METHOD_V1, PILLAR_ORDER } from "./methodology.js";

export function classifyBusinessScore(score) {
  if (score <= 39) return "Crítico";
  if (score <= 59) return "Frágil";
  if (score <= 74) return "Competitivo";
  if (score <= 89) return "Forte";
  return "Referência";
}

function calculatePillarScore(pillar) {
  const method = ORVALIA_METHOD_V1[pillar.pillar_id];
  const verifiable = pillar.criteria.filter(
    (criterion) => criterion.evidence_status !== "UNABLE_TO_VERIFY" && Number.isFinite(criterion.score)
  );

  if (!verifiable.length) {
    return { score: null, coverage: 0 };
  }

  const availableWeight = verifiable.reduce(
    (sum, criterion) => sum + method.criteria[criterion.criterion_id],
    0
  );

  const weightedScore = verifiable.reduce((sum, criterion) => {
    const normalizedWeight = method.criteria[criterion.criterion_id] / availableWeight;
    return sum + criterion.score * normalizedWeight;
  }, 0);

  return {
    score: Math.round(weightedScore),
    coverage: Math.round(availableWeight * 100)
  };
}

export function calculateScores(analysis) {
  const pillarMap = new Map(analysis.pillars.map((pillar) => [pillar.pillar_id, pillar]));
  const pillars = [];

  for (const pillarId of PILLAR_ORDER) {
    const pillar = pillarMap.get(pillarId);
    const result = calculatePillarScore(pillar);
    pillars.push({
      pillar_id: pillarId,
      label: ORVALIA_METHOD_V1[pillarId].label,
      weight: ORVALIA_METHOD_V1[pillarId].weight,
      score: result.score,
      coverage: result.coverage
    });
  }

  const verifiablePillars = pillars.filter((pillar) => pillar.score !== null);
  const totalAvailableWeight = verifiablePillars.reduce((sum, pillar) => sum + pillar.weight, 0);

  if (!totalAvailableWeight) {
    throw new Error("Não foi possível calcular o Business Score: nenhum pilar verificável.");
  }

  const rawBusinessScore = verifiablePillars.reduce((sum, pillar) => {
    const normalizedWeight = pillar.weight / totalAvailableWeight;
    return sum + pillar.score * normalizedWeight;
  }, 0);

  const businessScore = Math.round(rawBusinessScore);

  return {
    businessScore,
    classification: classifyBusinessScore(businessScore),
    pillars
  };
}

const LOW_STRATEGIC_VALUE_PATTERNS = [
  /\bcnpj\b/i,
  /raz[aã]o social/i,
  /rodap[eé]/i,
  /footer/i
];

function isLowStrategicValueFinding(item) {
  const haystack = `${item?.title || ""} ${item?.evidence || ""} ${item?.reason || ""}`;
  return LOW_STRATEGIC_VALUE_PATTERNS.some((pattern) => pattern.test(haystack));
}

function strategicSort(a, b) {
  const aLow = isLowStrategicValueFinding(a) ? 1 : 0;
  const bLow = isLowStrategicValueFinding(b) ? 1 : 0;
  if (aLow !== bLow) return aLow - bLow;
  return a.priority_rank - b.priority_rank;
}

const STANDARD_LIMITATIONS = [
  "Este scan utiliza exclusivamente informações públicas disponíveis no momento da análise.",
  "Dados internos de tráfego, CRM, vendas, conversão e mídia paga não foram considerados.",
  "Algumas plataformas e conteúdos podem restringir ou limitar o acesso automatizado."
];

export function buildPublicResult(analysis, scores) {
  const sortedProblems = [...analysis.problems].sort(strategicSort);
  const sortedOpportunities = [...analysis.opportunities].sort(strategicSort);

  return {
    company: analysis.company,
    business_score: scores.businessScore,
    classification: scores.classification,
    executive_insight: analysis.executive_insight,
    pillars: scores.pillars.map(({ pillar_id, label, score, coverage }) => ({
      pillar_id,
      label,
      score,
      coverage
    })),
    top_problems: sortedProblems.slice(0, 3).map(({ recommended_direction, ...problem }) => problem),
    top_opportunities: sortedOpportunities.slice(0, 3).map(({ recommended_direction, ...opportunity }) => opportunity),
    total_findings: analysis.problems.length + analysis.opportunities.length,
    locked: {
      problems: Math.max(analysis.problems.length - 3, 0),
      opportunities: Math.max(analysis.opportunities.length - 3, 0)
    },
    limitations: STANDARD_LIMITATIONS
  };
}
