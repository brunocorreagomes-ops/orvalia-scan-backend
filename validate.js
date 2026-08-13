import { ORVALIA_METHOD_V1, PILLAR_ORDER } from "./methodology.js";

export function validateAnalysisShape(analysis) {
  if (!analysis || typeof analysis !== "object") {
    throw new Error("Resposta analítica inválida.");
  }

  if (!Array.isArray(analysis.pillars) || analysis.pillars.length !== 6) {
    throw new Error("A Gemini não retornou os 6 pilares obrigatórios.");
  }

  const seenPillars = new Set();

  for (const pillar of analysis.pillars) {
    const method = ORVALIA_METHOD_V1[pillar.pillar_id];
    if (!method) throw new Error(`Pilar inválido: ${pillar.pillar_id}`);
    if (seenPillars.has(pillar.pillar_id)) throw new Error(`Pilar duplicado: ${pillar.pillar_id}`);
    seenPillars.add(pillar.pillar_id);

    if (!Array.isArray(pillar.criteria) || pillar.criteria.length !== 5) {
      throw new Error(`O pilar ${pillar.pillar_id} não contém 5 critérios.`);
    }

    const expected = new Set(Object.keys(method.criteria));
    const seenCriteria = new Set();

    for (const criterion of pillar.criteria) {
      if (!expected.has(criterion.criterion_id)) {
        throw new Error(`Critério ${criterion.criterion_id} está no pilar incorreto.`);
      }
      if (seenCriteria.has(criterion.criterion_id)) {
        throw new Error(`Critério duplicado: ${criterion.criterion_id}`);
      }
      seenCriteria.add(criterion.criterion_id);

      if (criterion.evidence_status === "UNABLE_TO_VERIFY" && criterion.score !== null) {
        throw new Error(`${criterion.criterion_id}: UNABLE_TO_VERIFY exige score null.`);
      }

      if (criterion.evidence_status !== "UNABLE_TO_VERIFY") {
        if (!Number.isInteger(criterion.score) || criterion.score < 0 || criterion.score > 100) {
          throw new Error(`${criterion.criterion_id}: score inválido.`);
        }
      }
    }

    for (const criterionId of expected) {
      if (!seenCriteria.has(criterionId)) {
        throw new Error(`Critério ausente em ${pillar.pillar_id}: ${criterionId}`);
      }
    }
  }

  for (const pillarId of PILLAR_ORDER) {
    if (!seenPillars.has(pillarId)) throw new Error(`Pilar ausente: ${pillarId}`);
  }

  return analysis;
}
