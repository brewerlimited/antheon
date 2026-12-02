/* Photos stay in this browser. Only bounded, serializable image data is exposed. */
export function createEvidence(container, { onChange = () => {} } = {}) {
  const MAX_PHOTOS = 3, MAX_BYTES = 12 * 1024 * 1024, MAX_MARKS = 20;
  const NS = 'http://www.w3.org/2000/svg';
  const controller = new AbortController();
  const signal = controller.signal;
  let items = [], selectedId = null, selectedMark = -1, drag = null;
  let generation = 0, busy = false, disposed = false, ratio = 1.5;
  const uid = () => `photo-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const rounded = n => Math.round(n * 10000) / 10000;
  const current = () => items.find(item => item.id === selectedId);
  const copy = () => items.map(item => ({ ...item, marks: item.marks.map(mark => ({ ...mark })) }));
  const notify = () => { if (!disposed) onChange(copy()); };
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function svgEl(tag, attributes = {}, text) {
    const node = document.createElementNS(NS, tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(text, action, className) {
    const node = el('button', className, text);
    node.type = 'button';
    node.dataset.action = action;
    return node;
  }
  const root = el('section', 'evidence');
  root.setAttribute('aria-label', 'Project photos and annotations');
  const head = el('div', 'evidence-head');
  const heading = el('div');
  heading.append(el('h3', '', 'Show us what you have in mind'), el('p', '', 'Add up to 3 photos. Draw over an area and tell us what needs doing.'));
  const uploadLabel = el('label', 'upload-label');
  uploadLabel.tabIndex = 0;
  uploadLabel.setAttribute('role', 'button');
  uploadLabel.setAttribute('aria-label', 'Add project photos, JPEG, PNG or WebP, maximum 12 megabytes each');
  const uploadText = el('span', '', '+ Add photos');
  const input = el('input', 'sr-only');
  input.type = 'file'; input.multiple = true; input.accept = 'image/jpeg,image/png,image/webp';
  input.tabIndex = -1;
  uploadLabel.append(uploadText, input);
  head.append(heading, uploadLabel);
  const message = el('p', 'evidence-message');
  message.setAttribute('role', 'status'); message.setAttribute('aria-live', 'polite'); message.hidden = true;
  const empty = el('div', 'evidence-empty');
  const icon = svgEl('svg', { viewBox: '0 0 40 40', fill: 'none', 'aria-hidden': 'true' });
  icon.append(svgEl('rect', { x: 5, y: 7, width: 30, height: 26, rx: 5, stroke: 'currentColor', 'stroke-width': 1.5 }), svgEl('circle', { cx: 26, cy: 15, r: 3, stroke: 'currentColor', 'stroke-width': 1.5 }), svgEl('path', { d: 'M6 28l9-10 8 9 5-5 7 8', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linejoin': 'round' }));
  const exampleButton = button('Try an example photo', 'example', 'secondary-button');
  empty.append(icon, el('h4', '', 'Every project starts somewhere.'), el('p', '', 'Upload a photo of your home or garden, then mark the areas you would like to change. Your photos stay on this device.'), exampleButton);
  const stage = el('div', 'photo-stage'); stage.hidden = true;
  const photo = el('img'); photo.draggable = false;
  photo.style.cssText = 'display:block;width:100%;height:100%;object-fit:contain;';
  const overlay = svgEl('svg', { viewBox: '0 0 1000 1000', preserveAspectRatio: 'none', role: 'group', 'aria-label': 'Photo annotation canvas. Drag to draw an area. Use Add area and the adjustment sliders without dragging.' });
  stage.append(photo, overlay);
  const thumbs = el('div', 'photo-thumbs'); thumbs.setAttribute('aria-label', 'Project photos');
  const actions = el('div', 'photo-actions');
  const addButton = button('Add area', 'add');
  const clearButton = button('Clear areas', 'clear');
  const removeButton = button('Remove photo', 'remove-photo');
  const hint = el('p', '', 'Drag to mark an area');
  actions.append(addButton, clearButton, removeButton, hint);
  const list = el('div', 'annotation-list');
  const options = el('div', 'annotation-options');
  options.setAttribute('aria-label', 'Adjust the selected area');
  root.append(head, message, empty, stage, thumbs, actions, list, options);
  container.appendChild(root);

  function report(text = '') { message.textContent = text; message.hidden = !text; }
  function controls() {
    input.disabled = busy || items.length >= MAX_PHOTOS;
    uploadLabel.setAttribute('aria-disabled', String(input.disabled));
    uploadText.textContent = busy ? 'Preparing photo…' : items.length >= MAX_PHOTOS ? '3 / 3 photos' : '+ Add photos';
    exampleButton.disabled = busy;
    addButton.disabled = !current() || current().marks.length >= MAX_MARKS;
    clearButton.disabled = !current()?.marks.length;
  }
  function sizeStage() {
    if (stage.hidden || disposed) return;
    const style = getComputedStyle(root);
    const available = Math.max(50, root.clientWidth - parseFloat(style.paddingLeft || 0) - parseFloat(style.paddingRight || 0));
    const maxHeight = parseFloat(getComputedStyle(stage).maxHeight) || 330;
    const width = Math.min(available, maxHeight * ratio);
    stage.style.width = `${width}px`;
    stage.style.height = `${width / ratio}px`;
    stage.style.flexShrink = '0';
  }
  function markNode(mark, index, temporary = false) {
    const selected = !temporary && index === selectedMark;
    const x = mark.x * 1000, y = mark.y * 1000, w = mark.width * 1000, h = mark.height * 1000;
    const group = svgEl('g', temporary ? { 'pointer-events': 'none' } : { 'data-mark': index, tabindex: 0, role: 'button', 'aria-label': `Area ${index + 1}${mark.note ? `: ${mark.note}` : '. Add a note below.'}`, 'aria-pressed': selected, style: 'cursor:move;outline:none' });
    group.append(svgEl('rect', { x, y, width: w, height: h, rx: 4, fill: '#009540', 'fill-opacity': selected ? .21 : .13, stroke: '#00B653', 'stroke-width': selected ? 3 : 2, 'vector-effect': 'non-scaling-stroke', ...(temporary ? { 'stroke-dasharray': '6 4' } : {}) }));
    if (selected) group.append(svgEl('rect', { x: x + 3, y: y + 3, width: Math.max(0, w - 6), height: Math.max(0, h - 6), rx: 3, fill: 'none', stroke: '#FFF', 'stroke-opacity': .85, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
    if (!temporary) {
      group.append(svgEl('rect', { x: x + 7, y: y + 7, width: 36, height: 37, rx: 9, fill: '#18382B' }));
      group.append(svgEl('text', { x: x + 25, y: y + 32, fill: '#FFF', 'font-family': 'Manrope, Arial, sans-serif', 'font-size': 24, 'font-weight': 600, 'text-anchor': 'middle', 'pointer-events': 'none' }, String(index + 1)));
    }
    return group;
  }
  function renderOverlay() {
    const focusedIndex = overlay.contains(container.getRootNode().activeElement) ? container.getRootNode().activeElement?.getAttribute('data-mark') : null;
    overlay.replaceChildren(svgEl('title', {}, 'Mark the areas you want to change'), svgEl('rect', { width: 1000, height: 1000, fill: 'transparent' }));
    current()?.marks.forEach((mark, index) => overlay.appendChild(markNode(mark, index)));
    if (drag?.type === 'new' && drag.mark) overlay.appendChild(markNode(drag.mark, -1, true));
    if (focusedIndex !== null) overlay.querySelector(`[data-mark="${focusedIndex}"]`)?.focus({ preventScroll: true });
  }
  function renderOptions() {
    options.replaceChildren();
    const mark = current()?.marks[selectedMark];
    options.hidden = !mark;
    if (!mark) return;
    for (const [field, labelText] of [['x', 'Left'], ['y', 'Top'], ['width', 'Width'], ['height', 'Height']]) {
      const label = el('label');
      const caption = el('span', '', `${labelText} · ${Math.round(mark[field] * 100)}%`);
      caption.dataset.caption = field;
      const range = el('input'); range.type = 'range'; range.dataset.adjust = field;
      range.min = ['x','y'].includes(field) ? '0' : '1'; range.max = '100'; range.step = '1'; range.value = String(Math.round(mark[field] * 100));
      range.setAttribute('aria-label', `Area ${selectedMark + 1} ${labelText.toLowerCase()}, percent of photo`);
      label.append(caption, range); options.appendChild(label);
    }
    updateRangeValues();
  }
  function updateRangeValues() {
    const mark = current()?.marks[selectedMark]; if (!mark) return;
    const limits = { x: 1 - mark.width, y: 1 - mark.height, width: 1 - mark.x, height: 1 - mark.y };
    for (const range of options.querySelectorAll('[data-adjust]')) {
      const field = range.dataset.adjust;
      range.max = String(Math.max(Number(range.min), Math.round(limits[field] * 100)));
      range.value = String(Math.round(mark[field] * 100));
      range.setAttribute('aria-valuetext', `${Math.round(mark[field] * 100)} percent`);
      options.querySelector(`[data-caption="${field}"]`).textContent = `${({ x: 'Left', y: 'Top', width: 'Width', height: 'Height' })[field]} · ${Math.round(mark[field] * 100)}%`;
    }
  }
  function renderList() {
    list.replaceChildren();
    current()?.marks.forEach((mark, index) => {
      const row = el('div', 'annotation-row'); row.dataset.row = String(index);
      if (index === selectedMark) row.style.cssText = 'background:#EDF4E8;padding:4px 6px;border-radius:6px';
      const number = el('span', '', String(index + 1).padStart(2, '0'));
      const note = el('input'); note.type = 'text'; note.value = mark.note; note.dataset.note = String(index); note.maxLength = 500;
      note.placeholder = 'What would you like to change here?';
      note.setAttribute('aria-label', `Note for area ${index + 1}`);
      const remove = button('×', 'remove-mark'); remove.dataset.index = String(index); remove.setAttribute('aria-label', `Remove area ${index + 1}`);
      row.append(number, note, remove); list.appendChild(row);
    });
    renderOptions(); controls();
  }
  function selectMark(index, rebuildList = true) {
    selectedMark = current()?.marks[index] ? index : -1;
    renderOverlay();
    if (rebuildList) renderList(); else renderOptions();
  }
  function render() {
    const item = current();
    const hasPhoto = Boolean(item);
    empty.hidden = hasPhoto; stage.hidden = !hasPhoto; thumbs.hidden = !hasPhoto;
    actions.hidden = !hasPhoto; list.hidden = !hasPhoto; options.hidden = !hasPhoto;
    thumbs.replaceChildren();
    items.forEach((entry, index) => {
      const thumb = button('', 'select-photo', 'photo-thumb'); thumb.dataset.id = entry.id;
      thumb.setAttribute('aria-pressed', String(entry.id === selectedId));
      thumb.setAttribute('aria-label', `Select photo ${index + 1}: ${entry.name}`);
      const thumbImage = el('img'); thumbImage.src = entry.dataUrl; thumbImage.alt = '';
      thumb.appendChild(thumbImage); thumbs.appendChild(thumb);
    });
    if (item) {
      if (photo.getAttribute('src') !== item.dataUrl) { photo.src = item.dataUrl; photo.alt = item.name; }
      hint.textContent = 'Drag to mark an area · Select a box to adjust';
      hint.title = item.name;
    } else { photo.removeAttribute('src'); photo.alt = ''; }
    renderOverlay(); renderList(); controls(); sizeStage();
  }
  function safeMark(value) {
    if (!value || typeof value !== 'object' || !['x', 'y', 'width', 'height'].every(field => typeof value[field] === 'number' && Number.isFinite(value[field]))) return null;
    const width = rounded(clamp(value.width, .01, 1)), height = rounded(clamp(value.height, .01, 1));
    return { x: rounded(clamp(value.x, 0, 1 - width)), y: rounded(clamp(value.y, 0, 1 - height)), width: rounded(width), height: rounded(height), note: typeof value.note === 'string' ? value.note.slice(0, 500) : '' };
  }
  async function imageData(src, preserve = false) {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = () => { image.onload = image.onerror = null; resolve(); };
      image.onerror = () => { image.onload = image.onerror = null; reject(new Error('This image could not be opened. Please try a JPEG, PNG or WebP photo.')); };
      image.src = src;
    });
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 100000000) throw new Error('This image is too large to prepare. Please use a smaller version.');
    if (preserve && src.startsWith('data:image/jpeg;base64,') && Math.max(image.naturalWidth, image.naturalHeight) <= 1600) return src;
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser could not prepare the photo.');
    context.fillStyle = '#FFFFFF'; context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const result = canvas.toDataURL('image/jpeg', .86);
    canvas.width = canvas.height = 1;
    if (!result.startsWith('data:image/jpeg;base64,')) throw new Error('This browser could not prepare the photo.');
    return result;
  }
  async function addFiles(files) {
    if (busy || disposed) return;
    const token = generation;
    busy = true; controls(); report('');
    const errors = [];
    for (const file of Array.from(files)) {
      if (disposed || token !== generation) return;
      if (items.length >= MAX_PHOTOS) { errors.push('You can add up to 3 photos. Remove one to add another.'); break; }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { errors.push(`${file.name}: choose a JPEG, PNG or WebP image.`); continue; }
      if (file.size > MAX_BYTES) { errors.push(`${file.name}: the maximum size is 12 MB.`); continue; }
      const src = URL.createObjectURL(file);
      try {
        const dataUrl = await imageData(src);
        if (disposed || token !== generation) return;
        const item = { id: uid(), name: String(file.name || 'Project photo').slice(0, 160), dataUrl, marks: [] };
        items.push(item); selectedId = item.id; selectedMark = -1; render(); notify();
      } catch (error) { errors.push(error.message); }
      finally { URL.revokeObjectURL(src); }
    }
    if (disposed || token !== generation) return;
    busy = false; input.value = ''; controls(); report(errors.join(' '));
  }
  async function example() {
    if (busy || items.length >= MAX_PHOTOS || disposed) return;
    const token = generation; busy = true; controls(); report('');
    try {
      const dataUrl = await imageData(new URL('./assets/parapet-restoration.webp', import.meta.url).href);
      if (disposed || token !== generation) return;
      const item = { id: uid(), name: 'Example photo — GJL brickwork', dataUrl, marks: [] };
      items.push(item); selectedId = item.id; selectedMark = -1; render(); notify();
    } catch (error) { if (!disposed && token === generation) report(error.message); }
    finally { if (!disposed && token === generation) { busy = false; controls(); } }
  }
  function cancelDrag() {
    if (!drag) return;
    const old = drag; drag = null;
    if (old.type === 'move') {
      const item = items.find(entry => entry.id === old.photoId);
      if (item?.marks[old.index]) item.marks[old.index] = old.original;
    }
    if (overlay.hasPointerCapture(old.pointerId)) overlay.releasePointerCapture(old.pointerId);
    renderOverlay(); updateRangeValues();
  }
  function removeMark(index) {
    const item = current(); if (!item?.marks[index]) return;
    cancelDrag(); item.marks.splice(index, 1); selectedMark = item.marks.length ? Math.min(index, item.marks.length - 1) : -1;
    renderOverlay(); renderList(); notify();
  }
  function click(event) {
    const target = event.target.closest('[data-action]'); if (!target || !root.contains(target)) return;
    const action = target.dataset.action;
    if (action === 'example') { void example(); return; }
    if (action === 'select-photo') { cancelDrag(); selectedId = target.dataset.id; selectedMark = -1; report(''); render(); return; }
    const item = current(); if (!item) return;
    if (action === 'add') {
      if (item.marks.length >= MAX_MARKS) { report('You can mark up to 20 areas in each photo.'); return; }
      cancelDrag(); item.marks.push({ x: .3, y: .3, width: .4, height: .4, note: '' }); selectedMark = item.marks.length - 1;
      report(''); renderOverlay(); renderList(); notify();
      list.querySelector(`[data-note="${selectedMark}"]`)?.focus({ preventScroll: true });
    } else if (action === 'clear') {
      cancelDrag(); item.marks = []; selectedMark = -1; renderOverlay(); renderList(); notify();
    } else if (action === 'remove-photo') {
      cancelDrag(); const index = items.findIndex(entry => entry.id === item.id);
      items.splice(index, 1); selectedId = items[Math.min(index, items.length - 1)]?.id || null; selectedMark = -1;
      report(''); render(); notify();
    } else if (action === 'remove-mark') removeMark(Number(target.dataset.index));
  }
  function coordinate(event) {
    const bounds = overlay.getBoundingClientRect();
    return { x: clamp((event.clientX - bounds.left) / Math.max(1, bounds.width), 0, 1), y: clamp((event.clientY - bounds.top) / Math.max(1, bounds.height), 0, 1) };
  }
  function pointerDown(event) {
    const item = current();
    if (!item || drag || event.button !== 0) return;
    const start = coordinate(event), target = event.target.closest('[data-mark]');
    if (target) {
      const index = Number(target.dataset.mark); selectedMark = index;
      drag = { type: 'move', pointerId: event.pointerId, photoId: item.id, index, start, original: { ...item.marks[index] }, changed: false };
      renderOverlay(); renderList();
      overlay.querySelector(`[data-mark="${index}"]`)?.focus({ preventScroll: true });
    } else {
      if (item.marks.length >= MAX_MARKS) { report('You can mark up to 20 areas in each photo.'); return; }
      drag = { type: 'new', pointerId: event.pointerId, photoId: item.id, start, mark: { ...start, width: 0, height: 0, note: '' } };
    }
    overlay.setPointerCapture(event.pointerId); event.preventDefault();
  }
  function pointerMove(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = coordinate(event);
    if (drag.type === 'new') {
      drag.mark = { x: Math.min(drag.start.x, point.x), y: Math.min(drag.start.y, point.y), width: Math.abs(point.x - drag.start.x), height: Math.abs(point.y - drag.start.y), note: '' };
    } else {
      const mark = current()?.marks[drag.index]; if (!mark) return;
      mark.x = rounded(clamp(drag.original.x + point.x - drag.start.x, 0, 1 - mark.width));
      mark.y = rounded(clamp(drag.original.y + point.y - drag.start.y, 0, 1 - mark.height));
      drag.changed = drag.changed || mark.x !== drag.original.x || mark.y !== drag.original.y;
      updateRangeValues();
    }
    renderOverlay(); event.preventDefault();
  }
  function pointerEnd(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.type === 'pointercancel' || event.type === 'lostpointercapture') { cancelDrag(); return; }
    const completed = drag; drag = null;
    if (overlay.hasPointerCapture(event.pointerId)) overlay.releasePointerCapture(event.pointerId);
    const item = current(); if (!item || item.id !== completed.photoId) return;
    if (completed.type === 'new') {
      if (completed.mark.width < .012 || completed.mark.height < .012) { renderOverlay(); report('Drag a rectangle over the area, or choose Add area below.'); return; }
      item.marks.push(safeMark(completed.mark)); selectedMark = item.marks.length - 1;
    }
    report(''); renderOverlay(); renderList();
    if (completed.type === 'new' || completed.changed) notify();
  }
  function edit(event) {
    const item = current(); if (!item) return;
    if (event.target.matches('[data-note]')) {
      const index = Number(event.target.dataset.note);
      if (item.marks[index]) { item.marks[index].note = event.target.value.slice(0, 500); renderOverlay(); notify(); }
    } else if (event.target.matches('[data-adjust]')) {
      const mark = item.marks[selectedMark]; if (!mark) return;
      const field = event.target.dataset.adjust, value = Number(event.target.value) / 100;
      const limit = field === 'x' ? 1 - mark.width : field === 'y' ? 1 - mark.height : field === 'width' ? 1 - mark.x : 1 - mark.y;
      mark[field] = rounded(clamp(value, ['x','y'].includes(field) ? 0 : .01, limit));
      renderOverlay(); updateRangeValues(); notify();
    }
  }
  function focus(event) {
    const focusedArea = event.target.closest('[data-mark]');
    if (focusedArea && overlay.contains(focusedArea)) {
      const index = Number(focusedArea.dataset.mark);
      if (index !== selectedMark) { selectedMark = index; renderOverlay(); renderList(); }
      return;
    }
    if (event.target.matches('[data-note]')) {
      const index = Number(event.target.dataset.note);
      if (index !== selectedMark) {
        selectedMark = index; renderOverlay(); renderOptions();
        for (const row of list.children) row.style.cssText = Number(row.dataset.row) === index ? 'background:#EDF4E8;padding:4px 6px;border-radius:6px' : '';
      }
    }
  }
  function key(event) {
    if (event.target === uploadLabel && ['Enter', ' '].includes(event.key)) { event.preventDefault(); if (!input.disabled) input.click(); return; }
    const target = event.target.closest('[data-mark]'); if (!target) return;
    const index = Number(target.dataset.mark), mark = current()?.marks[index]; if (!mark) return;
    if (['Enter', ' '].includes(event.key)) { event.preventDefault(); selectMark(index); return; }
    if (['Delete', 'Backspace'].includes(event.key)) { event.preventDefault(); removeMark(index); return; }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault(); selectedMark = index;
      const step = event.shiftKey ? .05 : .01;
      if (event.key === 'ArrowLeft') mark.x = rounded(clamp(mark.x - step, 0, 1 - mark.width));
      if (event.key === 'ArrowRight') mark.x = rounded(clamp(mark.x + step, 0, 1 - mark.width));
      if (event.key === 'ArrowUp') mark.y = rounded(clamp(mark.y - step, 0, 1 - mark.height));
      if (event.key === 'ArrowDown') mark.y = rounded(clamp(mark.y + step, 0, 1 - mark.height));
      renderOverlay(); renderList(); notify();
    }
  }
  input.addEventListener('change', () => { void addFiles(input.files || []); }, { signal });
  photo.addEventListener('load', () => { ratio = photo.naturalWidth / Math.max(1, photo.naturalHeight); sizeStage(); }, { signal });
  root.addEventListener('click', click, { signal });
  root.addEventListener('input', edit, { signal });
  root.addEventListener('focusin', focus, { signal });
  root.addEventListener('keydown', key, { signal });
  overlay.addEventListener('pointerdown', pointerDown, { signal });
  overlay.addEventListener('pointermove', pointerMove, { signal });
  overlay.addEventListener('pointerup', pointerEnd, { signal });
  overlay.addEventListener('pointercancel', pointerEnd, { signal });
  overlay.addEventListener('lostpointercapture', pointerEnd, { signal });
  window.addEventListener('resize', sizeStage, { signal });
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(sizeStage) : null;
  observer?.observe(root);
  render();
  return {
    getData: copy,
    async load(values) {
      cancelDrag(); const token = ++generation; busy = true; controls(); report('');
      const loaded = [], ids = new Set(), errors = [];
      if (!Array.isArray(values)) errors.push('The saved photo data could not be read.');
      for (const value of (Array.isArray(values) ? values.slice(0, MAX_PHOTOS) : [])) {
        if (!value || typeof value.dataUrl !== 'string' || value.dataUrl.length > Math.ceil(MAX_BYTES * 4 / 3) + 100 || !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value.dataUrl)) { errors.push('An unsupported saved photo was skipped.'); continue; }
        try {
          const dataUrl = await imageData(value.dataUrl, true);
          if (disposed || token !== generation) return copy();
          let id = typeof value.id === 'string' && value.id.length ? value.id.slice(0, 100) : uid();
          if (ids.has(id)) id = uid(); ids.add(id);
          loaded.push({ id, name: typeof value.name === 'string' ? value.name.slice(0, 160) : 'Project photo', dataUrl, marks: Array.isArray(value.marks) ? value.marks.slice(0, MAX_MARKS).map(safeMark).filter(Boolean) : [] });
        } catch { errors.push('A saved photo could not be opened and was skipped.'); }
      }
      if (disposed || token !== generation) return copy();
      items = loaded; selectedId = items[0]?.id || null; selectedMark = -1; busy = false;
      render(); report(errors.join(' ')); notify();
      return copy();
    },
    reset() {
      if (disposed) return;
      cancelDrag(); generation++; busy = false; items = []; selectedId = null; selectedMark = -1;
      input.value = ''; report(''); render(); notify();
    },
    dispose() {
      if (disposed) return;
      cancelDrag(); disposed = true; generation++; controller.abort(); observer?.disconnect();
      photo.removeAttribute('src'); root.remove(); items = [];
    }
  };
}
