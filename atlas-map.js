/* SVG administrative atlas. All geographical data and shaded relief are supplied locally. */
(() => {
  'use strict';
  const api = window.AtlasGeo;
  const {geometry, ensure, all, base} = api.drawing;
  const ns = 'http://www.w3.org/2000/svg';
  const national = api.nationalCode;
  const rad = Math.PI / 180;
  const n = (Math.sin(25 * rad) + Math.sin(47 * rad)) / 2;
  const c = Math.cos(25 * rad) ** 2 + 2 * n * Math.sin(25 * rad);
  const rho0 = Math.sqrt(c - 2 * n * Math.sin(36 * rad)) / n;
  const countryBounds = [76, -55, 917, 658];
  const provinces = api.children(national);
  const groupedDirect = ['11', '12', '31', '50', '71', '81', '82'];
  const nationalAreas = all.filter(record => record.level === 'city' ||
    (record.level === 'county' && record.parent.endsWith('0000') && !groupedDirect.includes(record.code.slice(0, 2))));
  const provinceLabels = [
    ['新疆', 83.8, 40.4], ['西藏', 88.0, 31.25], ['青海', 95.5, 35.35], ['内蒙古', 111, 42.2],
    ['四川', 102.2, 30.0], ['云南', 101.0, 24.1], ['黑龙江', 127.2, 48.4],
    ['陕西', 108.2, 35.75], ['湖北', 112.5, 31.6], ['广西', 108.8, 23.5], ['山东', 118.9, 36.8],
  ];
  const contextLabels = [
    ['蒙古', 101.4, 46.5], ['俄罗斯', 125, 53.65], ['哈萨克斯坦', 71, 43.5],
    ['缅甸', 97.2, 22.2], ['越南', 105.8, 17.5], ['日本海', 135.2, 40.8],
    ['东海', 126, 29.4], ['南海', 113.6, 17.6],
  ];
  let sequence = 0;
  function svgNode(tag, attrs = {}, text = null) {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    if (text !== null) node.textContent = text;
    return node;
  }
  function project(lon, lat) {
    const rho = Math.sqrt(Math.max(0, c - 2 * n * Math.sin(lat * rad))) / n;
    const angle = n * (lon - 104) * rad;
    return [520 + 1100 * rho * Math.sin(angle), 310 + 1100 * (rho * Math.cos(angle) - rho0)];
  }
  function graticule() {
    const parts = [];
    function trace(points) { parts.push('M' + points.map(p => project(...p).map(v => v.toFixed(1)).join(',')).join(' ')); }
    for (let lon = 40; lon <= 165; lon += 5) {
      trace(Array.from({length: 72}, (_, i) => [lon, i - 5]));
    }
    for (let lat = 0; lat <= 65; lat += 5) {
      trace(Array.from({length: 126}, (_, i) => [i + 40, lat]));
    }
    return parts.join('');
  }
  const gridPath = graticule();
  const shortName = name => name.replace(/(维吾尔自治区|壮族自治区|回族自治区|特别行政区|自治区|省|市)$/, '');
  const shortMarker = name => name.replace(/(朝鲜族|傣族|白族|藏族羌族|藏族|彝族|苗族侗族|土家族苗族|蒙古族藏族|哈萨克|回族)自治州$/, '').replace(/自治州$|地区$|市$/g, '');
  function grade(value) {
    const bins = ['#77a5aa', '#81ada3', '#a7b78e', '#c8b473', '#e0b665'];
    return bins[value >= 80 ? 4 : value >= 60 ? 3 : value >= 40 ? 2 : value >= 20 ? 1 : 0];
  }
  const style = document.createElement('style');
  style.textContent = `
  .atlas-cartography{display:block;width:100%;height:100%;min-height:1px;background:#193c65;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;overflow:hidden}
  .atlas-cartography:active{cursor:grabbing}
  .atlas-cartography text{font-family:"PingFang SC","Microsoft YaHei",sans-serif}
  .atlas-cartography .atlas-area{cursor:pointer;stroke-linejoin:round;vector-effect:non-scaling-stroke;transition:fill .13s,fill-opacity .13s}
  .atlas-cartography .atlas-area:hover{fill:#8fb9c4;fill-opacity:.71;stroke:#c6dde2;stroke-width:1.15}
  .atlas-cartography .geo-focus:focus-visible{outline:none;filter:brightness(1.5)}
  .atlas-cartography .map-ink{pointer-events:none;vector-effect:non-scaling-stroke;stroke-linejoin:round;stroke-linecap:round}
  .atlas-cartography .pin{cursor:pointer}
  .atlas-cartography .pin:hover circle{stroke:#fff1c3}
  .atlas-cartography .map-label{pointer-events:none;text-anchor:middle;dominant-baseline:middle;paint-order:stroke fill;stroke:rgba(31,57,79,.76);stroke-width:1.6px;stroke-linejoin:round}
  `;
  document.head.append(style);
  api.mount = (container, options = {}) => {
    if (!(container instanceof Element)) throw new Error('需要提供地图容器');
    const id = 'atlas-map-' + ++sequence;
    const canvas = svgNode('svg', {class: 'atlas-cartography', role: 'group', 'aria-label': '中国行政区划交互地图', tabindex: '0'});
    const defs = svgNode('defs');
    const world = svgNode('g');
    const baseLayer = svgNode('g', {'pointer-events': 'none'});
    const areas = svgNode('g');
    const outlines = svgNode('g', {'pointer-events': 'none'});
    const focusOutline = svgNode('g', {'pointer-events': 'none'});
    const ink = svgNode('g');
    const inset = svgNode('g', {'pointer-events': 'none'});
    const clip = svgNode('clipPath', {id: id + '-inset'});
    const clipRect = svgNode('rect');
    clip.append(clipRect); defs.append(clip);
    // Fade only the terrain at the map frame. Boundaries and geographic symbols retain their full contrast.
    const shadeFrame = svgNode('linearGradient', {id: id + '-terrain-gradient', x1: 0, y1: 0, x2: 0, y2: 1, gradientUnits: 'objectBoundingBox'});
    for (const [offset, color] of [['0%','#000'], ['9%','#fff'], ['90%','#fff'], ['100%','#000']]) {
      shadeFrame.append(svgNode('stop', {offset, 'stop-color':color}));
    }
    const terrainMask = svgNode('mask', {id:id+'-terrain-mask', maskUnits:'userSpaceOnUse', x:0, y:0, width:'100%', height:'100%'});
    terrainMask.append(svgNode('rect', {x:0,y:0,width:'100%',height:'100%',fill:'url(#'+id+'-terrain-gradient)'}));
    defs.append(shadeFrame, terrainMask);
    const terrain = svgNode('g', {'pointer-events':'none', mask:'url(#'+id+'-terrain-mask)'});
    const terrainImage = svgNode('image', {x:-1330,y:-850,width:3660,height:2440,href:new URL('assets/atlas-relief.webp',base),preserveAspectRatio:'none'});
    terrain.append(terrainImage);
    baseLayer.append(svgNode('path', {d:gridPath, fill:'none', stroke:'#91b2ca', 'stroke-width':'.45', opacity:'.17', class:'map-ink'}));
    world.append(baseLayer, areas, outlines, focusOutline);
    canvas.append(defs, terrain, world, ink, inset);
    container.replaceChildren(canvas);
    let width = 600, height = 400, scale = 1, tx = 0, ty = 0;
    let selected = api.get(options.selected || '222400')?.code || '222400';
    let scope = national, colored = null, destroyed = false, labels = [];
    let scopeVersion = 0;
    const featured = (options.featured || ['222400']).map(value => api.get(typeof value === 'object' ? value.code : value)).filter(Boolean);
    function toScreen(x, y) { return [x * scale + tx, y * scale + ty]; }
    function screenGeo(point) { return toScreen(...project(...point)); }
    function currentBounds() {
      return scope === national ? countryBounds : (api.get(scope)?.bounds || countryBounds);
    }
    function fit() {
      const [left, top, right, bottom] = currentBounds();
      const px = scope === national ? Math.min(26, width * .06) : Math.min(74, width * .13);
      const py = scope === national ? Math.min(14, height * .043) : Math.min(45, height * .14);
      scale = Math.min((width - px * 2) / Math.max(.1, right - left), (height - py * 2) / Math.max(.1, bottom - top));
      tx = width / 2 - scale * (left + right) / 2;
      ty = height / 2 - scale * (top + bottom) / 2;
      updateTransform();
    }
    function inScreen(x,y,margin = 12) { return x >= margin && y > margin && x <= width - margin && y < height - margin; }
    function textNode(label, x, y, attrs) {
      return svgNode('text', {x, y, class: 'map-label', 'font-size': 10, fill: '#b8ced8', ...attrs}, label);
    }
    function drawInset() {
      inset.replaceChildren();
      if (scope !== national || width < 300) return;
      const w = width >= 530 ? 54 : 42, h = w * 1.38, x = width - w - 55, y = height - h - 9;
      for (const [key,value] of Object.entries({x: x + 1,y: y + 1,width:w-2,height:h-2})) clipRect.setAttribute(key,value);
      inset.append(svgNode('rect', {x,y,width:w,height:h,rx:1,fill:'#1b3b59',stroke:'#7692a5','stroke-width':.65,opacity:.92}));
      const cropped = svgNode('g', {'clip-path': 'url(#' + id + '-inset)'});
      const [cx,cy] = project(113.5, 12.5), s = h / 405;
      const chart = svgNode('g', {transform:'translate('+(x+w/2-cx*s)+' '+(y+h*.47-cy*s)+') scale('+s+')'});
      chart.append(svgNode('path',{d:geometry.land,fill:'#476581'}));
      chart.append(svgNode('path',{d:geometry.paths['460000'],fill:'#87a5af'}));
      for (const entry of geometry.lines) chart.append(svgNode('path',{d:entry[1],fill:'none',stroke:'#a2b9c1','stroke-width':2}));
      cropped.append(chart); inset.append(cropped);
      inset.append(svgNode('rect',{x:x+.5,y:y+h-13,width:w-1,height:12,fill:'#1b3b59',opacity:'.9'}),textNode('南海诸岛',x+w/2,y+h-6.2,{'font-size':8,'letter-spacing':.6,fill:'#acc0cf'}));
    }
    function drawMarkers() {
      ink.replaceChildren();
      const occupied = [];
      const pinPositions = [];
      const overlaps = b => occupied.some(a => b[0] < a[2] + 3 && b[2] > a[0] - 3 && b[1] < a[3] + 3 && b[3] > a[1] - 3);
      function labelRecord(rec, active) {
        const [x,y] = screenGeo(rec.center);
        if (!inScreen(x,y,4)) return;
        pinPositions.push([x,y]);
        const label = active ? rec.name : shortMarker(rec.name);
        const group = svgNode('g', {'data-adcode':rec.code, class:'pin geo-focus',role:'button',tabindex:0,'aria-label':rec.name});
        group.append(svgNode('title',{},rec.name));
        if (active) {
          group.append(svgNode('circle',{cx:x,cy:y,r:11.5,fill:'#e0ba72','fill-opacity':.12,stroke:'#f4d796','stroke-opacity':.5,'stroke-width':.7}));
          group.append(svgNode('circle',{cx:x,cy:y,r:6,fill:'#203d58',stroke:'#f1d18a','stroke-width':1.35}));
        }
        group.append(svgNode('circle',{cx:x,cy:y,r:active?2.9:2.7,fill:active?'#ffe39f':'#e8c386',stroke:'#f6da9e','stroke-width':.65}));
        const font = active ? 11.5 : 10.5, w = label.length*font+(active?12:0), h = active?19:13;
        const choices = [[x+10,y-h-3],[x+10,y+4],[x-w-11,y-h-3],[x-w-11,y+4],[x-w/2,y-h-10]];
        let choice = choices.find(([l,t])=>l>=4 && l+w<=width-4 && t>=3 && t+h<height-4 && !overlaps([l,t,l+w,t+h]));
        if (!choice && active) choice = [Math.min(width-w-3,Math.max(3,x+6)),Math.max(3,y-h-6)];
        if (choice) {
          const [left,top]=choice;
          if(active) group.append(svgNode('rect',{x:left,y:top,width:w,height:h,rx:3,fill:'#203c55','fill-opacity':.94,stroke:'#ba9a65','stroke-width':.65}));
          group.append(textNode(label,left+w/2,top+h/2+.8,{'font-size':font,fill:active?'#ffe2a7':'#f6d595','font-weight':active?'600':'500'}));
          occupied.push([left,top,left+w,top+h]);
        }
        group.append(svgNode('circle',{cx:x,cy:y,r:9,fill:'transparent'}));
        ink.append(group);
      }
      const selectedRecord=api.get(selected);
      const inScope = r => scope===national || r.code===scope || api.ancestors(r.code).some(a=>a.code===scope);
      if(selectedRecord && selectedRecord.code!==national && inScope(selectedRecord)) labelRecord(selectedRecord,true);
      for (const rec of featured) {
        if (rec.code===selected || rec.code===scope || !inScope(rec)) continue;
        const [x,y]=screenGeo(rec.center);
        if (!pinPositions.some(p=>Math.hypot(p[0]-x,p[1]-y)<11)) labelRecord(rec,false);
      }
      const background = svgNode('g',{'pointer-events':'none'});
      function quietLabel(name,x,y,attrs) {
        const size=+attrs['font-size']||10,w=name.length*(size+1);
        const box=[x-w/2,y-size/2,x+w/2,y+size/2];
        if (!inScreen(x,y,14) || overlaps(box) || pinPositions.some(p=>Math.abs(x-p[0])<w/2+6 && Math.abs(y-p[1])<size/2+4)) return;
        occupied.push(box); background.append(textNode(name,x,y,attrs));
      }
      if(scope===national) {
        for (const [name,lon,lat] of provinceLabels) quietLabel(name,...screenGeo([lon,lat]),{'font-size':width<480?9.2:11,'letter-spacing':1.9,'fill':'#dbe6ea',opacity:.94});
        for (const [name,lon,lat] of contextLabels) quietLabel(name,...screenGeo([lon,lat]),{'font-size':9.2,'letter-spacing':3,fill:'#a0b4c8',opacity:.58});
      } else for(const rec of labels) if(rec.code!==selected) quietLabel(shortName(rec.name),...screenGeo(rec.center),{'font-size':10,'letter-spacing':.45,'fill':'#d5e4e9'});
      ink.prepend(background);
    }
    function updateTransform() {
      const transform='translate('+tx+' '+ty+') scale('+scale+')';
      world.setAttribute('transform',transform);
      terrainImage.setAttribute('transform',transform);
      drawMarkers();
    }
    function drawSelection() {
      focusOutline.replaceChildren();
      const path = geometry.paths[selected];
      if (!path || selected===national) return;
      focusOutline.append(svgNode('path',{d:path,class:'map-ink',fill:colored?'none':'#d7b778','fill-opacity':.53,stroke:'#f0d394','stroke-width':1.15,'fill-rule':'evenodd'}));
    }
    function makeArea(rec, mode, interactive) {
      const d=geometry.paths[rec.code];
      if (!d) return null;
      const comparable=scope===national ? (mode!=='province' || ['110000','120000','310000','500000'].includes(rec.code)) : interactive;
      const value=comparable ? colored?.[rec.code] : undefined;
      const known=value!==undefined && value!==null && Number.isFinite(Number(value));
      let fill=mode==='province' ? '#77a6b8' : '#6194ab';
      let opacity=mode==='province'?.28:.20;
      if(scope!==national && interactive) {fill='#77a6b6';opacity=.39;}
      if(colored) {
        fill=known ? grade(Number(value)) : '#637e92';
        opacity=known ? .97 : (comparable ? .90 : .82);
      }
      const props={d,fill,'fill-opacity':opacity,stroke:mode==='province'?'#b0c5cc':'#abc4ce','stroke-opacity':mode==='province'?.70:.53,'stroke-width':mode==='province'?.83:(scope===national?.38:.8),'fill-rule':'evenodd',class:interactive?'atlas-area':'map-ink'};
      if(interactive) Object.assign(props,{'data-adcode':rec.code,'aria-label':rec.name});
      const path=svgNode('path',props);
      if(interactive) path.append(svgNode('title',{},rec.name));
      return path;
    }
    function drawGeography() {
      areas.replaceChildren();outlines.replaceChildren();
      const add=(rec,mode,active)=>{const path=makeArea(rec,mode,active);if(path) areas.append(path);};
      for(const rec of provinces) add(rec,'province',scope===national);
      if(scope===national) {
        for(const rec of nationalAreas) add(rec,'city',true);
        labels=[];
      } else {
        const region=api.get(scope);labels=api.children(scope);
        if(region.level==='city') {
          const siblings=api.children(region.parent);
          for(const rec of siblings) if(rec.code!==scope) add(rec,'city',false);
        }
        for(const rec of labels) add(rec,rec.level,true);
        if(!labels.length) add(region,region.level,true);
      }
      outlines.append(svgNode('path',{d:geometry.rivers,fill:'none',stroke:'#82b7cc','stroke-opacity':.55,'stroke-width':.46,class:'map-ink'}));
      if(scope===national) for(const rec of provinces) outlines.append(svgNode('path',{d:geometry.paths[rec.code],fill:'none',stroke:'#bad0d6','stroke-opacity':.62,'stroke-width':.78,class:'map-ink'}));
      for(const entry of geometry.lines) outlines.append(svgNode('path',{d:entry[1],fill:'none',stroke:'#c0ced1','stroke-opacity':.72,'stroke-width':.85,class:'map-ink'}));
      drawSelection();drawInset();drawMarkers();
    }
    function loadScope() {
      const record=api.get(scope),version=++scopeVersion;
      drawGeography();
      if(scope===national) return Promise.resolve();
      return ensure(record.code.slice(0,2)+'0000').then(()=>{
        if(version===scopeVersion && !destroyed) drawGeography();
      }).catch(()=>{
        if(version===scopeVersion && !destroyed) canvas.setAttribute('aria-label','地区边界加载失败，可重新选择地区');
      });
    }
    function setScope(code) {
      const record=api.get(code);
      if(!record) return;
      const nextScope=record.level==='county' ? record.parent : record.code;
      const changed=nextScope!==scope;
      scope=nextScope;
      fit();const loading=loadScope();
      if(changed) options.onScope?.(api.get(scope));
      return loading;
    }
    function select(code, preferences={}) {
      const record=api.get(code);
      if(!record) return;
      selected=record.code;
      if(preferences.drill) return setScope(selected);
      drawSelection(); drawMarkers();
    }
    function choose(code, drillRequested=false) {
      const rec=api.get(code);
      if(!rec) return;
      select(code,{drill:drillRequested});
      options.onSelect?.(rec);
    }
    function zoomAt(factor,x=width/2,y=height/2) {
      if(!Number.isFinite(factor) || factor<=0) return;
      const b=currentBounds();
      const baseline=Math.min(width/(b[2]-b[0]),height/(b[3]-b[1]));
      const next=Math.max(baseline*.55,Math.min(baseline*26,scale*factor));
      const ratio=next/scale;
      tx=x-(x-tx)*ratio;ty=y-(y-ty)*ratio;scale=next;
      updateTransform();
    }
    let initialFrame=true;
    const resize = () => {
      const rect=container.getBoundingClientRect();
      if(rect.width<1 || rect.height<1) return;
      const oldWidth=width,oldHeight=height;
      width=rect.width;height=rect.height;
      canvas.setAttribute('viewBox','0 0 '+width+' '+height);
      if(initialFrame || Math.abs(width-oldWidth)>120 || Math.abs(height-oldHeight)>100) {fit();initialFrame=false;}
      else {tx+=(width-oldWidth)/2;ty+=(height-oldHeight)/2;updateTransform();}
      drawInset();
    };
    let drag=null, suppressClick=false, pinchSpan=null, lastActivation=null;
    const fingers = new Map();
    const span=()=>{const p=[...fingers.values()];return Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);};
    function viewportPoint(event) {const r=canvas.getBoundingClientRect();return {x:event.clientX-r.left,y:event.clientY-r.top};}
    canvas.addEventListener('pointerdown',event=>{
      if(event.button!==0) return;
      const p=viewportPoint(event);fingers.set(event.pointerId,p);
      if(fingers.size===1){drag={...p,baseX:tx,baseY:ty};suppressClick=false;}
      if(fingers.size===2){pinchSpan=span();drag=null;suppressClick=true;}
    });
    canvas.addEventListener('pointermove',event=>{
      if(!fingers.has(event.pointerId))return;
      const p=viewportPoint(event);fingers.set(event.pointerId,p);
      if(fingers.size===2) {
        const distance=span(),positions=[...fingers.values()];
        if(pinchSpan>0)zoomAt(distance/pinchSpan,(positions[0].x+positions[1].x)/2,(positions[0].y+positions[1].y)/2);
        pinchSpan=distance;
      } else if(drag) {
        const dx=p.x-drag.x,dy=p.y-drag.y;
        if(Math.hypot(dx,dy)>4) {
          if(!suppressClick)canvas.setPointerCapture(event.pointerId);
          suppressClick=true;tx=drag.baseX+dx;ty=drag.baseY+dy;updateTransform();
        }
      }
    });
    function release(event) {fingers.delete(event.pointerId);drag=null;pinchSpan=null;}
    canvas.addEventListener('pointerup',release);
    canvas.addEventListener('pointercancel',release);
    canvas.addEventListener('pointerleave',event=>{if(!canvas.hasPointerCapture(event.pointerId))release(event);});
    canvas.addEventListener('click',event=>{
      if(suppressClick){suppressClick=false;return;}
      const code=event.target.closest('[data-adcode]')?.getAttribute('data-adcode');
      if(!code)return;
      const now=performance.now(), twice=lastActivation?.code===code && now-lastActivation.time<480;
      lastActivation={code,time:now};
      choose(code,twice);
    });
    canvas.addEventListener('wheel',event=>{
      event.preventDefault();
      const p=viewportPoint(event); zoomAt(Math.exp(-Math.max(-140,Math.min(140,event.deltaY))*.002),p.x,p.y);
    },{passive:false});
    canvas.addEventListener('keydown',event=>{
      if(event.key==='Enter' || event.key===' ') {
        const code=event.target.closest('[data-adcode]')?.getAttribute('data-adcode');
        if(code){event.preventDefault(); choose(code,event.shiftKey);}
      } else if(['+','=','-','Home'].includes(event.key)) {
        event.preventDefault();if(event.key==='Home')setScope(national);else zoomAt(event.key==='-'?.8:1.25);
      }
    });
    const observer = new ResizeObserver(resize); observer.observe(container);
    resize();loadScope();
    return {
      select, drill:setScope, reset:()=>setScope(national), zoomBy:factor=>zoomAt(factor),
      setValues(values) { colored=values;drawGeography(); },
      getScope:()=>api.get(scope),
      destroy(){destroyed=true;observer.disconnect();canvas.remove();},
    };
  };
})();
