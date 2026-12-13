/* Pure inventory operations. Only metadata is used, never file contents. */
const Inventory = (() => {
  function source(name) {
    return {name, entries:[], bytes:0, errors:0};
  }
  function record(out, file, path) {
    out.entries.push({name:file.name, size:file.size, path});
    out.bytes += file.size;
  }
  async function readTree(root, signal, notify) {
    const out = source(root.name);
    const stack = [[root,'']];
    const batch = [];
    async function flush() {
      const rows = await Promise.all(batch.splice(0).map(async ([handle, path]) => {
        try { return [await handle.getFile(),path]; } catch { return null; }
      }));
      signal.throwIfAborted();
      for (const row of rows) {
        if (row) record(out,...row);
        else out.errors++;
      }
      notify(out);
    }
    while (stack.length) {
      signal.throwIfAborted();
      const [dir, base] = stack.pop();
      try {
        for await (const handle of dir.values()) {
          signal.throwIfAborted();
          const path = base + handle.name;
          if (handle.kind === 'directory') stack.push([handle,path+'/']);
          else batch.push([handle,path]);
          if (batch.length >= 32) await flush();
        }
      } catch (e) {
        if (signal.aborted || dir === root) throw e;
        out.errors++;
      }
    }
    if (batch.length) await flush();
    return out;
  }

  async function readSelection(files, signal, notify) {
    const root = files[0]?.webkitRelativePath?.split('/')[0];
    if (!root) throw new Error('Seleção de pastas indisponível');
    const out = source(root);
    for (let i = 0; i < files.length; i++) {
      signal.throwIfAborted();
      const file = files[i];
      record(out,file,file.webkitRelativePath.slice(root.length+1));
      if (i%500 === 499) {
        notify(out);
        await new Promise(res => setTimeout(res,0));
      }
    }
    return out;
  }

  function summarize(sources) {
    let count=0, bytes=0, errors=0, repeats=0;
    const seen = new Map(), matches = new Map();
    const folders = [];
    for (const [category, item] of sources) {
      count += item.entries.length;
      bytes += item.bytes;
      errors += item.errors;
      folders.push({category, count:item.entries.length, bytes:item.bytes, errors:item.errors});
      for (const entry of item.entries) {
        const key = entry.size + '/' + entry.name.normalize('NFC').toLowerCase();
        if (!seen.has(key)) {
          seen.set(key,{category,entry});
          continue;
        }
        repeats++;
        if (!matches.has(key) && matches.size < 50) matches.set(key,[seen.get(key)]);
        const list = matches.get(key);
        if (list) list.push({category,entry});
      }
    }
    // Only report may cross the local display boundary. It contains no paths or names.
    return {report:{folders, count, bytes, errors, repeats}, groups:[...matches.values()]};
  }
  return {readTree, readSelection, summarize};
})();