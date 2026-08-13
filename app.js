const form = document.querySelector('#scan-form');
const hero = document.querySelector('#hero');
const formSection = document.querySelector('#scan-form-section');
const loading = document.querySelector('#loading');
const result = document.querySelector('#result');
const errorBox = document.querySelector('#form-error');

const stages = [
  ['Analisando posicionamento...', 'Clareza da oferta, público, diferenciação e proposta de valor.'],
  ['Avaliando Site & UX...', 'Estrutura, navegação, hierarquia e experiência percebida.'],
  ['Verificando conversão...', 'CTA, contato, próximo passo e mecanismos de captura.'],
  ['Buscando sinais de autoridade...', 'Provas sociais, credenciais, cases e reputação externa.'],
  ['Mapeando descoberta digital...', 'Clareza semântica, estrutura pública e presença externa.'],
  ['Avaliando AI Readiness...', 'Entidade, profundidade informacional e evidências externas.'],
  ['Consolidando o Business Score...', 'Priorizando riscos e oportunidades com base nas evidências.']
];

const PILLAR_COMMERCIAL_COPY = {
  positioning: 'A clareza da proposta, diferenciação e mensagem ainda oferece espaço para tornar o valor percebido mais imediato.',
  site_ux: 'A experiência digital pode reduzir fricção e facilitar o caminho entre interesse, entendimento e próxima ação.',
  conversion: 'Existem sinais de que o caminho entre interesse e contato pode capturar melhor a intenção comercial.',
  authority: 'A percepção de confiança pode ser fortalecida com evidências mais claras e corroboráveis para apoiar a decisão de compra.',
  discovery: 'Há espaço para ampliar a capacidade da empresa de ser encontrada nos contextos em que o cliente procura uma solução.',
  ai_readiness: 'A presença pode ser estruturada para que mecanismos de IA compreendam melhor quem é a empresa, o que oferece e em quais contextos recomendá-la.'
};

let stageTimer;

function startLoadingStages() {
  let index = 0;
  const title = document.querySelector('#loading-title');
  const detail = document.querySelector('#loading-detail');
  title.textContent = stages[0][0];
  detail.textContent = stages[0][1];
  stageTimer = setInterval(() => {
    index = Math.min(index + 1, stages.length - 1);
    title.textContent = stages[index][0];
    detail.textContent = stages[index][1];
  }, 3300);
}

function stopLoadingStages() {
  clearInterval(stageTimer);
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function businessHook(score) {
  if (score >= 90) return 'Sua presença é madura. O próximo ganho está nos pontos menos evidentes.';
  if (score >= 75) return 'Sua base é forte. O próximo ganho está nos pontos que uma análise superficial normalmente não mostra.';
  if (score >= 60) return 'Sua presença funciona, mas ainda existe distância entre estar presente e capturar todo o potencial digital.';
  if (score >= 40) return 'Há fragilidades relevantes entre presença, confiança e capacidade de transformar interesse em ação.';
  return 'Existem pontos críticos que merecem prioridade antes de ampliar investimento em aquisição e crescimento.';
}

function conversionCopy(score) {
  if (score >= 75) {
    return {
      title: 'Uma base forte esconde onde está o próximo ganho.',
      copy: 'Fale com Bruno agora e leve o benchmark competitivo, os achados sem cortes e a ordem exata de execução — antes que um concorrente feche essa distância primeiro.'
    };
  }
  if (score >= 60) {
    return {
      title: 'Presença você já tem. Performance ainda não.',
      copy: 'O Diagnóstico Estratégico organiza tudo por impacto e mostra o que atacar primeiro. Chame o Bruno e comece a corrigir hoje, não no próximo trimestre.'
    };
  }
  return {
    title: 'Cada semana sem corrigir isso é cliente indo para o concorrente.',
    copy: 'O Diagnóstico Estratégico separa o urgente do que pode esperar e vira um plano de ação real. Fale com Bruno agora e trate isso como prioridade.'
  };
}

function pillarHtml(pillar) {
  const score = pillar.score ?? 0;
  const coverage = pillar.coverage ?? 0;
  return `
    <div class="pillar-row">
      <div class="pillar-top"><span>${escapeHtml(pillar.label)}</span><span class="pillar-score">${pillar.score ?? 'N/V'}</span></div>
      <div class="bar"><i style="width:${score}%"></i></div>
      ${coverage < 100 ? `<div class="coverage">Cobertura verificável: ${coverage}%</div>` : ''}
    </div>`;
}

function problemHtml(item) {
  return `
    <article class="finding">
      <div class="finding-title"><span>${escapeHtml(item.title)}</span><span class="badge">${escapeHtml(item.severity)}</span></div>
      <p>${escapeHtml(item.evidence)}</p>
      <p><strong>Impacto:</strong> ${escapeHtml(item.impact)}</p>
    </article>`;
}

function opportunityHtml(item) {
  return `
    <article class="finding">
      <div class="finding-title"><span>${escapeHtml(item.title)}</span><span class="badge">${escapeHtml(item.potential)}</span></div>
      <p>${escapeHtml(item.reason)}</p>
    </article>`;
}

function getBiggestGap(data) {
  const candidates = (data.pillars || []).filter((pillar) => Number.isFinite(pillar.score));
  if (!candidates.length) return null;
  return [...candidates].sort((a, b) => a.score - b.score)[0];
}

function relatedFinding(data, pillarId) {
  const problem = (data.top_problems || []).find((item) => item.pillar_id === pillarId);
  if (problem) return problem.impact || problem.evidence || '';
  const opportunity = (data.top_opportunities || []).find((item) => item.pillar_id === pillarId);
  if (opportunity) return opportunity.reason || '';
  return PILLAR_COMMERCIAL_COPY[pillarId] || 'Este pilar concentra uma das maiores oportunidades relativas identificadas no scan.';
}

function lockedPreviewHtml(index, type) {
  const labels = type === 'opportunity'
    ? ['OPORTUNIDADE ADICIONAL', 'POTENCIAL NÃO EXIBIDO']
    : ['ACHADO ADICIONAL', 'RISCO NÃO EXIBIDO'];
  return `
    <article class="locked-preview">
      <div class="locked-preview-top"><span>${labels[index % labels.length]}</span><span>🔒</span></div>
      <div class="blur-line long"></div>
      <div class="blur-line medium"></div>
      <div class="locked-preview-meta">Disponível no diagnóstico completo</div>
    </article>`;
}

function renderCommercialLayer(data) {
  const score = Number(data.business_score || 0);
  document.querySelector('#score-hook').textContent = businessHook(score);

  const gap = getBiggestGap(data);
  if (gap) {
    document.querySelector('#gap-title').textContent = gap.label;
    document.querySelector('#gap-score').textContent = gap.score;
    document.querySelector('#gap-text').textContent = relatedFinding(data, gap.pillar_id);
    const hidden = (data.locked?.problems || 0) + (data.locked?.opportunities || 0);
    document.querySelector('#gap-teaser').textContent = hidden > 0
      ? `Este é apenas o gap mais visível. Há ${hidden} achado${hidden === 1 ? '' : 's'} adicional${hidden === 1 ? '' : 'is'} que não aparecem neste scan gratuito.`
      : 'O diagnóstico completo transforma este gap em prioridades e ações recomendadas.';
  }

  const revealed = (data.top_problems || []).length + (data.top_opportunities || []).length;
  const total = Math.max(Number(data.total_findings || 0), revealed);
  const hidden = Math.max(total - revealed, 0);
  const percent = total > 0 ? Math.min(100, Math.round((revealed / total) * 100)) : 100;

  document.querySelector('#findings-count-title').textContent = hidden > 0
    ? `${total} achados identificados. Você viu ${revealed}.`
    : `${revealed} achados revelados neste scan.`;
  document.querySelector('#findings-count-copy').textContent = hidden > 0
    ? `O Business Scan mostra os sinais prioritários. Os outros ${hidden} achados permanecem reservados para a análise aprofundada, onde são conectados a prioridade, esforço e direção recomendada.`
    : 'O diagnóstico estratégico aprofunda os achados, compara contexto competitivo e transforma a análise em uma ordem clara de execução.';
  document.querySelector('#reveal-meter-fill').style.width = `${percent}%`;
  document.querySelector('#revealed-label').textContent = `${revealed} revelados`;
  document.querySelector('#locked-label').textContent = hidden > 0 ? `${hidden} no diagnóstico` : 'aprofundamento disponível';

  const previewCount = hidden > 0 ? Math.min(3, hidden) : 2;
  document.querySelector('#locked-previews').innerHTML = Array.from({ length: previewCount }, (_, index) =>
    lockedPreviewHtml(index, index % 2 === 0 ? 'opportunity' : 'risk')
  ).join('');

  const conversion = conversionCopy(score);
  document.querySelector('#conversion-title').textContent = conversion.title;
  document.querySelector('#conversion-copy').textContent = conversion.copy;
}

function renderResult(data, formData) {
  document.querySelector('#result-company').textContent = `${data.company.name} · ${data.company.website_url}`;
  document.querySelector('#score-value').textContent = data.business_score;
  document.querySelector('#score-classification').textContent = data.classification;
  document.querySelector('#executive-insight').textContent = data.executive_insight;
  document.querySelector('#pillar-list').innerHTML = data.pillars.map(pillarHtml).join('');
  document.querySelector('#problem-list').innerHTML = data.top_problems.map(problemHtml).join('');
  document.querySelector('#opportunity-list').innerHTML = data.top_opportunities.map(opportunityHtml).join('');

  renderCommercialLayer(data);

  const gapForMessage = getBiggestGap(data);
  const gapLine = gapForMessage ? ` O maior gap encontrado foi em ${gapForMessage.label} (${gapForMessage.score}/100).` : '';
  const message = `Olá, Bruno. Sou ${formData.contactName}, da ${formData.companyName}. Fiz o Orvalia Business Scan e tirei ${data.business_score}/100.${gapLine} Quero o Diagnóstico Estratégico completo com o plano de ação.`;
  const whatsappNumber = '5511978959567';
  document.querySelector('#diagnostic-cta').href = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;

  const limitations = document.querySelector('#limitations');
  if (Array.isArray(data.limitations) && data.limitations.length) {
    limitations.hidden = false;
    limitations.innerHTML = `<strong>Limitações metodológicas deste scan:</strong><br>${data.limitations.map(escapeHtml).join('<br>')}`;
  } else {
    limitations.hidden = true;
  }

  loading.hidden = true;
  result.hidden = false;
  result.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  result.hidden = true;

  const formData = Object.fromEntries(new FormData(form).entries());
  formSection.hidden = true;
  hero.hidden = true;
  loading.hidden = false;
  loading.scrollIntoView({ behavior: 'smooth', block: 'start' });
  startLoadingStages();

  try {
    const response = await fetch('/api/business-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData)
    });

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Não foi possível concluir o scan.');
    renderResult(data, formData);
  } catch (error) {
    loading.hidden = true;
    hero.hidden = false;
    formSection.hidden = false;
    errorBox.textContent = error.message || 'Erro ao executar o scan.';
    errorBox.hidden = false;
    formSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } finally {
    stopLoadingStages();
  }
});

document.querySelectorAll('[data-scroll-form]').forEach((button) => {
  button.addEventListener('click', () => formSection.scrollIntoView({ behavior: 'smooth' }));
});

document.querySelector('#new-scan').addEventListener('click', () => {
  result.hidden = true;
  hero.hidden = false;
  formSection.hidden = false;
  form.reset();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
