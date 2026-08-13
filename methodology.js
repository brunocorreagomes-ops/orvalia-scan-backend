export const ORVALIA_METHOD_V1 = {
  positioning: {
    label: "Posicionamento",
    weight: 0.20,
    criteria: {
      offer_clarity: 0.30,
      audience_need_clarity: 0.20,
      differentiation: 0.20,
      value_proposition: 0.20,
      message_consistency: 0.10
    }
  },
  site_ux: {
    label: "Site & UX",
    weight: 0.20,
    criteria: {
      above_fold_clarity: 0.25,
      information_architecture: 0.20,
      navigation: 0.20,
      legibility_hierarchy: 0.20,
      perceived_experience: 0.15
    }
  },
  conversion: {
    label: "Conversão",
    weight: 0.20,
    criteria: {
      primary_cta: 0.25,
      contact_ease: 0.20,
      offer_next_step: 0.20,
      objection_reduction: 0.20,
      capture_mechanisms: 0.15
    }
  },
  authority: {
    label: "Autoridade & Confiança",
    weight: 0.15,
    criteria: {
      social_proof: 0.25,
      credentials: 0.20,
      cases_results: 0.20,
      institutional_transparency: 0.20,
      external_reputation: 0.15
    }
  },
  discovery: {
    label: "Descoberta Digital",
    weight: 0.15,
    criteria: {
      semantic_clarity: 0.25,
      indexable_content: 0.20,
      local_sector_relevance: 0.20,
      page_structure: 0.20,
      external_presence: 0.15
    }
  },
  ai_readiness: {
    label: "AI Readiness",
    weight: 0.10,
    criteria: {
      entity_clarity: 0.25,
      semantic_structure: 0.25,
      information_depth: 0.20,
      qa_content: 0.15,
      external_evidence: 0.15
    }
  }
};

export const PILLAR_ORDER = Object.keys(ORVALIA_METHOD_V1);
