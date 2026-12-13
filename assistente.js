/* No prompts in URLs or local storage. The user decides what to paste. */
function reviewRequest(text) {
  document.getElementById('draft').value = text;
  document.getElementById('copy-status').textContent = '';
  document.getElementById('review').showModal();
}
(() => {
  const dialog = document.getElementById('review');
  const draft = document.getElementById('draft');
  const status = document.getElementById('copy-status');
  document.getElementById('close-review').onclick = () => dialog.close();
  document.getElementById('copy-review').onclick = () => {
    if (!draft.value.trim()) { draft.focus(); return; }
    const manual = () => {
      draft.focus();
      draft.select();
      status.textContent = 'Copie o texto selecionado e use “Só abrir ChatGPT”.';
    };
    if (!navigator.clipboard?.writeText) {manual(); return;}
    navigator.clipboard.writeText(draft.value).then(() => {
      status.textContent = 'Pedido copiado. Cole no ChatGPT. Se a janela não abriu, use “Só abrir ChatGPT”.';
    }, manual);
    window.open('https://chatgpt.com/', '_blank','noopener,noreferrer');
  };
})();