/* An editable, metre-based drawing. The SVG root stays mounted during a drag. */
export function createPlan(container, { onChange = () => {} } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const id = `plan-${Math.random().toString(36).slice(2, 9)}`;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 680 520');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Interactive architectural drawing. Drag the circular handles to resize. Use arrow keys on a focused handle, or the dimension fields.');
  svg.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;user-select:none;overflow:visible';
  container.appendChild(svg);
  let config = { service: 'extensions', houseWidth: 8, houseDepth: 7, width: 4.5, depth: 3.5, height: 2.8, placement: 'rear', offset: 0, storeys: 1, roof: 'flat', wallStyle: 'straight', openingWidth: 2.4 };
  let drag = null;
  let projection = { scale: 1, x: 0, y: 0 };
  let disposed = false;
  const green = '#50754B', ink = '#38433A', soft = '#879082', line = '#A9AEA2';
  const round = n => Math.round(n * 10) / 10;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const number = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const metres = n => `${Number(n).toFixed(1)} m`;
  const fieldNames = { houseWidth: 'Existing home width', houseDepth: 'Existing home depth', width: 'Project width', depth: 'Project depth', height: 'Affected area height', openingWidth: 'Opening width', offset: 'Position along the house' };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function range(field) {
    if (field === 'houseWidth' || field === 'houseDepth') return [4, 16];
    if (field === 'width') return [['extensions', 'alterations'].includes(config.service) ? 2 : 1, 12];
    if (field === 'depth') return [config.service === 'extensions' ? 1.5 : .2, 8];
    if (field === 'height') return [config.service === 'alterations' ? 2.1 : .5, 4];
    if (field === 'openingWidth') return [1, Math.min(6, config.width - .5)];
    const edge = config.placement === 'side' ? config.houseDepth : config.houseWidth;
    const along = config.placement === 'side' ? config.depth : config.width;
    return [1 - (edge + along) / 2, (edge + along) / 2 - 1];
  }
  function normalize() {
    for (const field of ['houseWidth', 'houseDepth', 'width', 'depth', 'height', 'openingWidth']) {
      const defaults = { houseWidth: 8, houseDepth: 7, width: 4.5, depth: 3.5, height: 2.8, openingWidth: 2.4 };
      const [min, max] = range(field);
      config[field] = clamp(number(config[field], defaults[field]), min, max);
    }
    const [min, max] = range('offset');
    config.offset = clamp(number(config.offset, 0), min, max);
  }
  function fit(minX, minY, maxX, maxY, padding = 76) {
    const width = Math.max(maxX - minX, 1), height = Math.max(maxY - minY, 1);
    const scale = Math.min((680 - padding * 2) / width, 330 / height);
    projection = { scale, x: 340 - (minX + maxX) / 2 * scale, y: 260 - (minY + maxY) / 2 * scale };
  }
  const X = x => projection.x + x * projection.scale;
  const Y = y => projection.y + y * projection.scale;
  const S = n => n * projection.scale;
  const l = (x1, y1, x2, y2, stroke = line, extra = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" ${extra}/>`;
  const text = (x, y, value, fill = ink, size = 12, extra = '') => `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" ${extra}>${esc(value)}</text>`;
  function dimH(x1, x2, y, label, color = green) {
    const center = (x1 + x2) / 2, labelWidth = Math.max(42, label.length * 6.2 + 12);
    return `<g pointer-events="none">${l(x1, y - 5, x1, y + 5, color)}${l(x2, y - 5, x2, y + 5, color)}${l(x1, y, x2, y, color, 'stroke-width=".8"')}<rect x="${center - labelWidth/2}" y="${y-10}" width="${labelWidth}" height="20" rx="5" fill="#F7F8F3"/>${text(center,y+4,label,color,11,'text-anchor="middle" font-weight="600"')}</g>`;
  }
  function dimV(x, y1, y2, label, color = green) {
    const center = (y1 + y2) / 2;
    return `<g pointer-events="none">${l(x-5,y1,x+5,y1,color)}${l(x-5,y2,x+5,y2,color)}${l(x,y1,x,y2,color,'stroke-width=".8"')}<g transform="translate(${x},${center}) rotate(-90)"><rect x="-${label.length*3.1+6}" y="-10" width="${label.length*6.2+12}" height="20" rx="5" fill="#F7F8F3"/>${text(0,4,label,color,11,'text-anchor="middle" font-weight="600"')}</g></g>`;
  }
  function handle(field, x, y, axis = 'x', direction = 1) {
    const [min, max] = range(field);
    return `<g class="plan-handle" data-field="${field}" data-axis="${axis}" data-direction="${direction}" tabindex="0" role="slider" aria-label="${fieldNames[field]}" aria-valuemin="${round(min)}" aria-valuemax="${round(max)}" aria-valuenow="${round(config[field])}" aria-valuetext="${metres(config[field])}" style="cursor:${axis==='x'?'ew':'ns'}-resize"><circle cx="${x}" cy="${y}" r="21" fill="transparent"/><circle class="handle-halo" cx="${x}" cy="${y}" r="14" fill="${green}" opacity=".10"/><circle class="handle-ring" cx="${x}" cy="${y}" r="8" fill="#fff" stroke="${green}" stroke-width="2"/><path d="${axis==='x'?`M ${x-3} ${y-2} L ${x-5} ${y} L ${x-3} ${y+2} M ${x+3} ${y-2} L ${x+5} ${y} L ${x+3} ${y+2}`:`M ${x-2} ${y-3} L ${x} ${y-5} L ${x+2} ${y-3} M ${x-2} ${y+3} L ${x} ${y+5} L ${x+2} ${y+3}`}" fill="none" stroke="${green}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  }
  function home(w = config.houseWidth, d = config.houseDepth) {
    let out = `<rect x="${X(0)}" y="${Y(0)}" width="${S(w)}" height="${S(d)}" fill="#E7E8DE" stroke="${ink}" stroke-width="3"/>`;
    out += l(X(w*.53),Y(0),X(w*.53),Y(d*.68),line,'stroke-width="2"');
    out += l(X(0),Y(d*.54),X(w*.32),Y(d*.54),line,'stroke-width="2"');
    out += l(X(w*.44),Y(d*.54),X(w),Y(d*.54),line,'stroke-width="2"');
    const door = Math.min(S(w*.12), 29), dx = X(w*.32), dy = Y(d*.54);
    out += `<path d="M${dx} ${dy} L${dx} ${dy-door} A${door} ${door} 0 0 1 ${dx+door} ${dy}" fill="none" stroke="${line}" stroke-width="1"/>`;
    out += l(X(w*.12),Y(0),X(w*.36),Y(0),'#F7F8F3','stroke-width="5"');
    out += l(X(w*.12),Y(0)-2,X(w*.36),Y(0)-2,line,'stroke-width="1"');
    out += l(X(w*.12),Y(0)+2,X(w*.36),Y(0)+2,line,'stroke-width="1"');
    out += l(X(w*.68),Y(0),X(w*.89),Y(0),'#F7F8F3','stroke-width="5"');
    out += l(X(w*.68),Y(0)-2,X(w*.89),Y(0)-2,line,'stroke-width="1"');
    out += l(X(w*.68),Y(0)+2,X(w*.89),Y(0)+2,line,'stroke-width="1"');
    out += text(X(w*.26),Y(d*.29),'LIVING',soft,9,'text-anchor="middle" letter-spacing="1.5"');
    out += text(X(w*.765),Y(d*.29),'KITCHEN',soft,9,'text-anchor="middle" letter-spacing="1.5"');
    out += text(X(w*.5),Y(d*.8),'Existing home',ink,12,'text-anchor="middle" font-weight="500"');
    return out;
  }
  function extension() {
    const w = config.houseWidth, d = config.houseDepth;
    const ex = config.placement === 'side' ? w : (w - config.width) / 2 + config.offset;
    const ey = config.placement === 'side' ? (d - config.depth) / 2 + config.offset : d;
    fit(Math.min(0,ex),Math.min(0,ey),Math.max(w,ex+config.width),Math.max(d,ey+config.depth));
    let out = home();
    out += `<g data-action="move" tabindex="0" role="slider" aria-label="Move extension along the house" aria-valuemin="${round(range('offset')[0])}" aria-valuemax="${round(range('offset')[1])}" aria-valuenow="${round(config.offset)}" aria-valuetext="${metres(config.offset)} offset" style="cursor:grab"><rect x="${X(ex)}" y="${Y(ey)}" width="${S(config.width)}" height="${S(config.depth)}" fill="#E1EACF" stroke="${green}" stroke-width="2.5"/><rect x="${X(ex)+5}" y="${Y(ey)+5}" width="${Math.max(0,S(config.width)-10)}" height="${Math.max(0,S(config.depth)-10)}" fill="url(#${id}-hatch)" stroke="${green}" stroke-opacity=".24" stroke-width=".7"/>`;
    if (S(config.width)>95) {
      out += text(X(ex+config.width/2),Y(ey+config.depth/2)-3,'Your extension',green,13,'text-anchor="middle" font-weight="600"');
      out += text(X(ex+config.width/2),Y(ey+config.depth/2)+16,`${(config.width*config.depth).toFixed(1)} m²`,green,11,'text-anchor="middle"');
    } else out += text(X(ex+config.width/2),Y(ey+config.depth/2)+4,`${(config.width*config.depth).toFixed(1)} m²`,green,11,'text-anchor="middle" font-weight="600"');
    out += '</g>';
    const seamStart = config.placement==='side'?Math.max(0,ey):Math.max(0,ex), seamEnd = config.placement==='side'?Math.min(d,ey+config.depth):Math.min(w,ex+config.width);
    out += config.placement==='side'?l(X(w),Y(seamStart),X(w),Y(seamEnd),green,'stroke-width="2" stroke-dasharray="5 4"'):l(X(seamStart),Y(d),X(seamEnd),Y(d),green,'stroke-width="2" stroke-dasharray="5 4"');
    out += dimH(X(0),X(w),Y(0)-26,metres(w),soft)+dimV(X(0)-27,Y(0),Y(d),metres(d),soft);
    out += dimH(X(ex),X(ex+config.width),Y(ey+config.depth)+27,metres(config.width));
    out += dimV(X(ex+config.width)+29,Y(ey),Y(ey+config.depth),metres(config.depth));
    out += handle('houseWidth',X(w),Y(0),'x')+handle('houseDepth',X(0),Y(d),'y');
    out += handle('width',X(ex+config.width),Y(ey+config.depth/2),'x',config.placement==='rear'?2:1)+handle('depth',X(ex+config.width/2),Y(ey+config.depth),'y',config.placement==='side'?2:1);
    return out;
  }
  function wall() {
    const w=config.width, d=config.depth, corner=config.wallStyle==='corner', t=.28;
    fit(0,0,w,corner?d:Math.max(2,w*.30));
    const y=corner?0:Math.max(2,w*.30)/2;
    let out=`<path d="M${X(0)},${Y(y)} H${X(w)} V${Y(y+t)} H${X(corner?t:0)} ${corner?`V${Y(d)} H${X(0)}`:''} Z" fill="url(#${id}-brick)" stroke="${green}" stroke-width="2.5"/>`;
    out += dimH(X(0),X(w),Y(y)-32,`${metres(w)} length`);
    out += handle('width',X(w),Y(y+t/2),'x');
    if(corner) out += dimV(X(0)-34,Y(0),Y(d),`${metres(d)} return`)+handle('depth',X(t/2),Y(d),'y');
    out += text(X(w/2),Y(y)+62,config.service==='stonework'?'Stone wall footprint':config.service==='brickwork'?'Brickwork footprint':'Garden wall footprint',ink,14,'text-anchor="middle" font-weight="600"');
    out += text(X(w/2),Y(y)+82,corner?'Corner arrangement':'Straight arrangement',soft,11,'text-anchor="middle"');
    return out;
  }
  function alterations() {
    const w=config.width,d=config.houseDepth,o=config.openingWidth,start=(w-o)/2;
    fit(0,0,w,d);
    let out=home(w,d);
    out += l(X(start),Y(d),X(start+o),Y(d),'#F7F8F3','stroke-width="7"');
    out += l(X(start),Y(d),X(start+o),Y(d),'#BA825C','stroke-width="2.5" stroke-dasharray="6 5"');
    out += l(X(start),Y(d)-7,X(start),Y(d)+7,green,'stroke-width="3"')+l(X(start+o),Y(d)-7,X(start+o),Y(d)+7,green,'stroke-width="3"');
    out += dimH(X(0),X(w),Y(0)-27,metres(w),soft)+dimV(X(0)-28,Y(0),Y(d),metres(d),soft);
    out += dimH(X(start),X(start+o),Y(d)+31,`${metres(o)} opening`);
    out += handle('openingWidth',X(start+o),Y(d),'x',2)+handle('width',X(w),Y(0),'x');
    return out;
  }
  function decorative() {
    const w=config.width,d=config.depth;
    fit(-.6,-.6,w+.6,d+.6);
    let out=`<rect x="${X(0)}" y="${Y(0)}" width="${S(w)}" height="${S(d)}" rx="2" fill="#E5EBD9" stroke="${green}" stroke-width="2"/>`;
    const cols=Math.max(3,Math.round(w/1.2)),rows=Math.max(2,Math.round(d/.9));
    for(let r=0;r<rows;r++)for(let c=0;c<cols;c++) out+=`<rect x="${X(c*w/cols)+Math.min(3,S(w/cols)*.12)}" y="${Y(r*d/rows)+Math.min(3,S(d/rows)*.12)}" width="${Math.max(.5,S(w/cols)-Math.min(6,S(w/cols)*.24))}" height="${Math.max(.5,S(d/rows)-Math.min(6,S(d/rows)*.24))}" rx="1.5" fill="${(r+c)%3===0?'#D7DFC9':'#EFF1E7'}" stroke="#BAC7AA" stroke-width=".7"/>`;
    out+=`<rect x="${X(w/2)-75}" y="${Y(d/2)-23}" width="150" height="46" rx="6" fill="#F7F8F3" fill-opacity=".94"/>`;
    out+=text(X(w/2),Y(d/2)-2,'Decorative footprint',ink,13,'text-anchor="middle" font-weight="600"')+text(X(w/2),Y(d/2)+15,`${(w*d).toFixed(1)} m²`,green,11,'text-anchor="middle"');
    return out+dimH(X(0),X(w),Y(d)+28,metres(w))+dimV(X(w)+29,Y(0),Y(d),metres(d))+handle('width',X(w),Y(d/2),'x')+handle('depth',X(w/2),Y(d),'y');
  }
  function elevation() {
    const w=config.width,h=config.height,fw=Math.max(8,w+2),fh=Math.max(4.8,h+1.2),left=(fw-w)/2,bottom=fh-.5,top=bottom-h;
    fit(0,-.6,fw,fh+.5);
    let out=`<rect x="${X(0)}" y="${Y(0)}" width="${S(fw)}" height="${S(fh)}" fill="url(#${id}-brick)" stroke="#A9AEA2" stroke-width="2"/>`;
    out+=l(X(-.2),Y(0),X(fw+.2),Y(0),ink,'stroke-width="4"')+l(X(-.5),Y(fh),X(fw+.5),Y(fh),ink,'stroke-width="1.5"');
    out+=`<rect x="${X(left)}" y="${Y(top)}" width="${S(w)}" height="${S(h)}" fill="#DDE8C9" fill-opacity=".91" stroke="${green}" stroke-width="2.5"/><rect x="${X(left)+5}" y="${Y(top)+5}" width="${S(w)-10}" height="${S(h)-10}" fill="url(#${id}-hatch)"/>`;
    out+=text(X(fw/2),Y(top+h/2)-5,config.service==='repairs'?'Repair area':'Repointing area',green,14,'text-anchor="middle" font-weight="600"');
    out+=text(X(fw/2),Y(top+h/2)+17,`${(w*h).toFixed(1)} m²`,green,12,'text-anchor="middle"');
    out+=dimH(X(left),X(left+w),Y(bottom)+27,metres(w))+dimV(X(left+w)+30,Y(top),Y(bottom),metres(h));
    out+=handle('width',X(left+w),Y(top+h/2),'x',2)+handle('height',X(left+w/2),Y(top),'y',-1);
    return out;
  }
  function render() {
    if(disposed)return;
    const active = container.getRootNode().activeElement;
    const focusField = svg.contains(active) ? active?.getAttribute('data-field') : null;
    const focusMove = svg.contains(active) && active?.getAttribute('data-action')==='move';
    const service=config.service;
    const isElevation=service==='repointing'||service==='repairs';
    const isWall=['walls','brickwork','stonework'].includes(service);
    const isExtension=!isElevation&&!isWall&&service!=='alterations'&&service!=='decorative';
    const drawing=isElevation?elevation():isWall?wall():service==='alterations'?alterations():service==='decorative'?decorative():extension();
    const hint=isExtension?'Drag handles to resize · Drag the extension to reposition':isElevation?'Drag the handles to size the affected area':'Drag the circular handles to adjust your dimensions';
    svg.innerHTML=`<title>${isElevation?'Editable elevation':'Editable floor plan'}</title><desc>${hint}. Arrow keys adjust a focused handle by 0.1 metres; hold Shift for 0.5 metres.</desc><defs><pattern id="${id}-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#D9DECF" stroke-width=".6" opacity=".48"/></pattern><pattern id="${id}-hatch" width="9" height="9" patternUnits="userSpaceOnUse"><path d="M-2 2L2 -2M0 9L9 0M7 11L11 7" stroke="${green}" stroke-width=".6" opacity=".14"/></pattern><pattern id="${id}-brick" width="32" height="16" patternUnits="userSpaceOnUse"><rect width="32" height="16" fill="#E7E5D9"/><path d="M0 0H32M0 8H32M0 16H32M16 0V8M0 8V16M32 8V16" fill="none" stroke="#C8C8B9" stroke-width=".65"/></pattern></defs><style>.plan-handle:focus{outline:none}.plan-handle:focus .handle-ring{stroke:#1F432D;stroke-width:3}.plan-handle:focus .handle-halo,.plan-handle:hover .handle-halo{opacity:.25}[data-action="move"]:focus{outline:none}[data-action="move"]:focus>rect:first-child{stroke-width:4}text{font-family:inherit} @media(prefers-reduced-motion:no-preference){.handle-halo{transition:opacity .15s}}</style><rect width="680" height="520" rx="15" fill="#F7F8F3"/><rect x="18" y="58" width="644" height="395" fill="url(#${id}-grid)"/>${text(28,32,isElevation?'FRONT ELEVATION':'PLAN VIEW',soft,10,'letter-spacing="1.8" font-weight="600"')}${text(652,32,'DIMENSIONS IN METRES',soft,9,'text-anchor="end" letter-spacing="1.1"')}<g>${drawing}</g><g pointer-events="none">${isExtension?`<rect x="28" y="461" width="10" height="10" rx="1" fill="#E7E8DE" stroke="${line}"/>${text(45,470,'Existing home',soft,10)}<rect x="135" y="461" width="10" height="10" rx="1" fill="#DDE8C9" stroke="${green}"/>${text(152,470,'Your extension',green,10)}`:service==='alterations'?`${l(28,466,47,466,'#BA825C','stroke-width="2" stroke-dasharray="4 3"')}${text(55,470,'Proposed opening',soft,10)}`:text(28,470,isElevation?'Shaded area = proposed work':'Shaded area = project footprint',soft,10)}${text(652,470,'CONCEPT DRAWING',soft,9,'text-anchor="end" letter-spacing="1"')}${text(340,501,hint,soft,10,'text-anchor="middle"')}</g>`;
    if(focusField)svg.querySelector(`[data-field="${focusField}"]`)?.focus({preventScroll:true});
    else if(focusMove)svg.querySelector('[data-action="move"]')?.focus({preventScroll:true});
  }
  function commit(patch) {
    const previousOffset=config.offset;
    config={...config,...patch};
    normalize();
    const clean={};
    for(const key of Object.keys(patch))clean[key]=config[key];
    if(config.offset!==previousOffset)clean.offset=config.offset;
    render();
    onChange(clean);
  }
  function point(event) {
    const matrix=svg.getScreenCTM();
    if(!matrix)return null;
    const pt=svg.createSVGPoint();pt.x=event.clientX;pt.y=event.clientY;
    return pt.matrixTransform(matrix.inverse());
  }
  function down(event) {
    if(event.button!==0||drag)return;
    const target=event.target.closest('[data-field],[data-action="move"]');
    if(!target||!svg.contains(target))return;
    const p=point(event);if(!p)return;
    const moving=target.getAttribute('data-action')==='move';
    const field=moving?'offset':target.getAttribute('data-field');
    const axis=moving?(config.placement==='side'?'y':'x'):target.getAttribute('data-axis');
    drag={pointerId:event.pointerId,field,axis,start:p[axis],value:config[field],scale:projection.scale,direction:moving?1:Number(target.getAttribute('data-direction')||1)};
    target.focus({preventScroll:true});
    svg.setPointerCapture(event.pointerId);
    svg.style.cursor=moving?'grabbing':axis==='x'?'ew-resize':'ns-resize';
    event.preventDefault();
  }
  function move(event) {
    if(!drag||event.pointerId!==drag.pointerId)return;
    const p=point(event);if(!p)return;
    const [min,max]=range(drag.field);
    const value=clamp(round(drag.value+(p[drag.axis]-drag.start)/drag.scale*drag.direction),min,max);
    if(config[drag.field]!==value)commit({[drag.field]:value});
    event.preventDefault();
  }
  function end(event) {
    if(!drag||event.pointerId!==drag.pointerId)return;
    const pointerId=drag.pointerId;drag=null;svg.style.cursor='';
    if(svg.hasPointerCapture(pointerId))svg.releasePointerCapture(pointerId);
  }
  function key(event) {
    if(!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
    const target=event.target.closest('[data-field],[data-action="move"]');
    if(!target)return;
    const field=target.getAttribute('data-field')||'offset';
    const [min,max]=range(field),amount=event.shiftKey?.5:.1;
    const value=event.key==='Home'?min:event.key==='End'?max:round(config[field]+(['ArrowRight','ArrowUp'].includes(event.key)?amount:-amount));
    commit({[field]:clamp(value,min,max)});
    event.preventDefault();
  }
  svg.addEventListener('pointerdown',down);
  svg.addEventListener('pointermove',move);
  svg.addEventListener('pointerup',end);
  svg.addEventListener('pointercancel',end);
  svg.addEventListener('lostpointercapture',end);
  svg.addEventListener('keydown',key);
  normalize();render();
  return {
    update(next={}) { config={...config,...next};normalize();render(); },
    dispose() {
      disposed=true;
      if(drag&&svg.hasPointerCapture(drag.pointerId))svg.releasePointerCapture(drag.pointerId);
      drag=null;
      svg.removeEventListener('pointerdown',down);svg.removeEventListener('pointermove',move);svg.removeEventListener('pointerup',end);svg.removeEventListener('pointercancel',end);svg.removeEventListener('lostpointercapture',end);svg.removeEventListener('keydown',key);svg.remove();
    }
  };
}
