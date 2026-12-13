(() => {
  const el = id => document.getElementById(id);
  const buttons = [...document.querySelectorAll('button[data-folder]')];
  const categories = new Map(buttons.map(b=>[b.dataset.folder,el(b.dataset.folder).querySelector('h3').textContent]));
  const selected = new Map();
  const handles = new Map();
  const input = el('folder-input');
  const number = n => n.toLocaleString('pt-BR');
  function format(bytes) {
    if (!bytes) return '0 B';
    const unit = Math.min(5, Math.floor(Math.log10(bytes)/3));
    const rounded = (bytes/1000**unit).toLocaleString('pt-BR',{maximumFractionDigits:2});
    return rounded+' '+['B','KB','MB','GB','TB','PB'][unit];
  }
  let active = null;
  let pending = '';
  let latest = null;
  function say(message) {el('feedback').textContent=message;}

  function render() {
    const {report,groups} = Inventory.summarize(selected);
    latest = report;
    for (const [id] of categories) {
      const source = selected.get(id), row = el(id);
      const label = row.querySelector('p');
      label.textContent = source ? source.name : 'Nenhuma pasta selecionada';
      label.title = source ? source.name : '';
      row.querySelector('button span').textContent = source ? 'Trocar' : 'Selecionar';
      row.querySelector('.count').textContent = source ? number(source.entries.length)+' arquivo(s) · '+format(source.bytes) : '';
    }
    el('coverage').textContent = selected.size+' de 3';
    el('size').textContent = selected.size ? format(report.bytes) : '—';
    el('entries').textContent = selected.size ? number(report.count) : '—';
    el('duplicates').textContent = selected.size ? number(report.repeats) : '—';
    el('failures').textContent = selected.size ? number(report.errors) : '—';
    el('clear').hidden = !selected.size;
    el('download').disabled = el('analyze').disabled = !selected.size || !!active;
    let cumulative = 0;
    for (const [index,id] of [...categories.keys()].entries()) {
      cumulative += selected.get(id)?.bytes || 0;
      el(['docs-bar','pics-bar','movies-bar'][index]).value = report.bytes ? cumulative/report.bytes : 0;
    }
    el('groups').replaceChildren();
    el('matches').hidden = !groups.length;
    for (const list of groups) {
      const li = document.createElement('li');
      li.textContent = list[0].entry.name+' · '+format(list[0].entry.size)+' · '+number(list.length)+' ocorrências';
      const detail = document.createElement('small');
      detail.textContent = list.slice(0,10).map(o=>categories.get(o.category)+' / '+o.entry.path).join('\n');
      if (list.length > 10) detail.textContent += '\nMais '+number(list.length-10)+' ocorrências.';
      li.append(detail);
      el('groups').append(li);
    }
  }
  function lock(controller) {
    active = controller;
    for (const b of buttons) b.disabled = !!controller;
    el('clear').disabled = !!controller;
    el('download').disabled = el('analyze').disabled = !!controller || !selected.size;
    el('cancel').hidden = !controller;
    el('alternate').hidden = true;
  }
  function showAlternate(id) {
    pending = id;
    if ('webkitdirectory' in input) {
      say('O navegador não conseguiu abrir a pasta. Tente o seletor alternativo ou escolha uma subpasta.');
      el('alternate').hidden = false;
    } else say('Abra o Guido One no Chrome ou Edge para computador e selecione uma pasta local.');
  }
  async function scan(id, handle, files) {
    if (active) return;
    const ctl = new AbortController();
    lock(ctl);
    let last = 0;
    const title = categories.get(id);
    say('Lendo '+title+'…');
    function progress(out) {
      if (performance.now() - last < 180) return;
      last = performance.now();
      say(title+' · '+number(out.entries.length)+' arquivos lidos…');
    }
    try {
      if (handle) {
        for (const [other, previous] of handles) {
          if (id === other) continue;
          if (await previous.resolve(handle) !== null || await handle.resolve(previous) !== null) {
            say('Essa pasta coincide com outra seleção em '+categories.get(other)+'. Escolha pastas separadas.');
            return;
          }
        }
      }
      const result = handle ? await Inventory.readTree(handle,ctl.signal,progress) :
        await Inventory.readSelection(files,ctl.signal,progress);
      ctl.signal.throwIfAborted();
      selected.set(id,result);
      if (handle) handles.set(id,handle); else handles.delete(id);
      render();
      say(result.errors ? title+' · Leitura parcial. Confira as permissões e as pastas indisponíveis.' :
        title+' · '+number(result.entries.length)+' arquivo(s) listado(s). Nenhum arquivo foi alterado.');
    } catch (err) {
      if (ctl.signal.aborted) say('Leitura cancelada. O inventário anterior foi mantido.');
      else if(handle) showAlternate(id);
      else say('Não foi possível ler a seleção. Confira a pasta e tente outra vez.');
    } finally {
      const offer = !el('alternate').hidden;
      lock(null);
      el('alternate').hidden = !offer;
      input.value='';
    }
  }
  function selectFallback(id) {
    if (!('webkitdirectory' in input)) { showAlternate(id); return; }
    pending = id;
    input.value='';
    input.click();
  }
  input.addEventListener('change', () => {
    if (input.files?.length) scan(pending,null,input.files);
    else say('Nenhum arquivo visível na seleção.');
  });
  el('alternate').onclick = () => selectFallback(pending);
  for (const b of buttons) b.onclick = async () => {
    if (active) return;
    const id = b.dataset.folder;
    if (!window.showDirectoryPicker) { selectFallback(id); return; }
    let handle;
    try {
      handle = await window.showDirectoryPicker({mode:'read',startIn:id,id:'guido-'+id});
    } catch (err) {
      if (err.name === 'AbortError') say('Seleção cancelada. Nenhum dado foi alterado.');
      else showAlternate(id);
      return;
    }
    await scan(id,handle);
  };
  el('cancel').onclick = () => active?.abort();
  el('clear').onclick = () => {
    selected.clear();
    handles.clear();
    input.value='';
    el('draft').value='';
    el('matches').open=false;
    el('alternate').hidden=true;
    render();
    say('Painel limpo. Os arquivos originais permanecem nos dispositivos.');
  };
  function summary() {
    const rows = latest.folders.map(f => categories.get(f.category)+' — '+number(f.count)+' arquivo(s), '+format(f.bytes)+', '+number(f.errors)+' falha(s)');
    return ['Guido One · Inventário local', ...rows,
      'Total de arquivos listados — '+number(latest.count),
      'Tamanho informado — '+format(latest.bytes)+' ('+number(latest.bytes)+' bytes)',
      'Possíveis repetições pelo nome e tamanho — '+number(latest.repeats),
      'Falhas de leitura detectadas — '+number(latest.errors),
      'As pastas não selecionadas ficam fora do cálculo. O conteúdo dos arquivos não foi comparado.'
    ].join('\n');
  }
  el('download').onclick = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF'+summary()],{type:'text/plain;charset=utf-8'}));
    const a = document.createElement('a');
    a.href=url;
    a.download='Guido-One-Resumo.txt';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  };
  el('analyze').onclick = () => reviewRequest(summary()+'\n\nAjude a planejar a sincronização deste acervo entre meus computadores e discos externos. Estime o espaço para as cópias e o backup, explicite as hipóteses e sugira uma ordem segura de verificação. Não presuma que arquivos parecidos sejam cópias. Não exclua nem altere arquivos.');
})();