(() => {
  // Keep existing personal bookmarks working after moving the command desktop.
  if (/^#(?:guido-(?:pc-|digital-|dot-|guardian-)|dot-|dailyQuestion$|quickSearch$|clock$|date$|weather|notes$|favoritos$)/.test(location.hash)) {
    location.replace('./comandos.html' + location.hash);
    return;
  }
  const byId = id => document.getElementById(id);
  const topics = {
    day: 'Organize meu dia por urgência. Cruze os compromissos da agenda, e-mails pendentes e obrigações. Mostre horários, conflitos e as três primeiras ações.',
    rent: 'Revise os aluguéis deste mês por imóvel. Separe o previsto, o que já foi recebido, atrasos e despesas. Identifique comprovantes que faltam e indique a próxima ação.',
    income: 'Organize meus proventos por ativo e data de pagamento. Separe valores já creditados, anunciados e estimados para os próximos 30 dias. Evite dupla contagem.'
  };
  const prepare = text => reviewRequest(text + '\n\nUse o horário de Recife e apenas fontes disponíveis e autorizadas. Identifique a data de referência, cite as fontes e indique o que falta verificar. Não presuma acesso aos sistemas do portal. Não altere dados nem execute ações externas.');
  document.querySelectorAll('[data-idea]').forEach(b => b.onclick = () => prepare(topics[b.dataset.idea]));
  byId('ask-form').onsubmit = e => {
    e.preventDefault();
    prepare(byId('ask').value.trim() || topics.day);
  };

  const query = byId('filter');
  const tiles = [...document.querySelectorAll('[data-search]')];
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const index = tiles.map(a => ({a, extra:a.hidden, text:normalize(a.textContent + ' ' + a.dataset.search)}));
  function filter() {
    const term = normalize(query.value);
    const words = term.split(/\s+/);
    for (const entry of index) {
      entry.a.hidden = term ? !words.every(w => entry.text.includes(w)) : entry.extra;
    }
    document.querySelector('.shortcuts').hidden = !document.querySelector('.quick a:not([hidden])');
    byId('nothing').hidden = tiles.some(a => !a.hidden);
    byId('my-systems').textContent = term ? 'Resultados' : 'Meus sistemas';
  }
  query.oninput = filter;
  byId('show-all').onclick = () => {
    query.value = '';
    filter();
    query.focus();
  };
  query.onkeydown = e => {
    if(e.key === 'Enter') tiles.find(a => !a.hidden)?.click();
  };
  document.addEventListener('keydown', e => {
    if(e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.matches('input, textarea') && !byId('review').open) {
      e.preventDefault();
      query.focus();
    }
  });
  window.addEventListener('pageshow', filter);
})();