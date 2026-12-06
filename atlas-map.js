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
  .map-stage{touch-action:none}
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
    const gestureSurface = container.closest('.map-stage') || container;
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
    function currentBounds() {
      return scope === national ? countryBounds : (api.get(scope)?.bounds || countryBounds);
    }
    const maxZoom = 20;
    let scopeNeedsRetry = false;
    let lastReportedView;
    function fitScale() {
      const [left, top, right, bottom] = currentBounds();
      const px = scope === national ? Math.min(26, width * .06) : Math.min(74, width * .13);
      const py = scope === national ? Math.min(14, height * .043) : Math.min(45, height * .14);
      return Math.min((width - px * 2) / Math.max(.1, right - left), (height - py * 2) / Math.max(.1, bottom - top));
    }
    function centeredOffset(atScale) {
      const [left, top, right, bottom] = currentBounds();
      return [width / 2 - (left + right) / 2 * atScale, height / 2 - (top + bottom) / 2 * atScale];
    }
    function notifyView() {
      const zoom = scale / fitScale();
      const [x, y] = centeredOffset(scale);
      const canFit = zoom > 1.0001 || Math.abs(tx - x) > .5 || Math.abs(ty - y) > .5;
      if (lastReportedView?.zoom === zoom && lastReportedView.canFit === canFit) return;
      lastReportedView = {zoom, canZoomIn: zoom < maxZoom - .0001, canZoomOut: zoom > 1.0001, canFit};
      options.onView?.(lastReportedView);
    }
    function fit() {
      scale = fitScale();
      [tx, ty] = centeredOffset(scale);
      updateTransform();
    }
    function boundedMove(x, y, atScale) {
      // Keep the edges of the active region within reach even after a long fling.
      const [left, top, right, bottom] = currentBounds();
      const [cx, cy] = centeredOffset(atScale);
      const travel = (span, viewport) => Math.max(0, (span - viewport) / 2) + Math.min(span, viewport) * .16;
      const dx = travel((right - left) * atScale, width);
      const dy = travel((bottom - top) * atScale, height);
      const nextX = Math.max(cx - dx, Math.min(cx + dx, x));
      const nextY = Math.max(cy - dy, Math.min(cy + dy, y));
      if (scale === atScale && tx === nextX && ty === nextY) return;
      tx = nextX; ty = nextY; scale = atScale;
      updateTransform();
    }
    function inScreen(x,y,margin = 12) { return x >= margin && y > margin && x <= width - margin && y < height - margin; }
    function textNode(label, x, y, attrs) {
      return svgNode('text', {x, y, class: 'map-label', 'font-size': 10, fill: '#b8ced8', ...attrs}, label);
    }
    let lastInset;
    function drawInset() {
      const key=scope===national && width>=300 ? width+"x"+height : null;
      if(key===lastInset) return;
      lastInset=key;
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
    const backgroundLabels = svgNode('g', {'pointer-events':'none'});
    ink.append(backgroundLabels);
    const pins = new Map();
    let places = [], labelScope = null, viewFrame = 0;
    function getPin(rec) {
      if (pins.has(rec.code)) return pins.get(rec.code);
      const group = svgNode('g', {'data-adcode':rec.code,class:'pin geo-focus',role:'button',tabindex:0,'aria-label':rec.name});
      const halo = svgNode('g');
      halo.append(svgNode('circle',{r:11.5,fill:'#e0ba72','fill-opacity':.12,stroke:'#f4d796','stroke-opacity':.5,'stroke-width':.7}),
        svgNode('circle',{r:6,fill:'#203d58',stroke:'#f1d18a','stroke-width':1.35}));
      const dot = svgNode('circle',{r:2.7,stroke:'#f6da9e','stroke-width':.65});
      const badge = svgNode('g');
      const backing = svgNode('rect',{rx:3,fill:'#203c55','fill-opacity':.94,stroke:'#ba9a65','stroke-width':.65});
      const name = textNode('',0,0);
      badge.append(backing,name);
      group.append(svgNode('title',{},rec.name),halo,dot,badge,svgNode('circle',{r:9,fill:'transparent'}));
      ink.append(group);
      const pin = {group,halo,dot,badge,backing,name,point:project(...rec.center)};
      pins.set(rec.code,pin);
      return pin;
    }
    function visible(node, show) {
      const hidden=node.hasAttribute('display');
      if (show && hidden) node.removeAttribute('display');
      else if (!show && !hidden) node.setAttribute('display','none');
    }
    function prepareLabels() {
      if (labelScope===scope) return;
      labelScope=scope;
      places=[];
      const add=(name,location,category)=>{
        const context=category==='context';
        const node=textNode(name,0,0,{
          'font-size':context?9.2:10,'letter-spacing':context?3:category==='province'?1.9:.45,
          fill:context?'#a0b4c8':category==='province'?'#dbe6ea':'#d5e4e9',opacity:context?.58:.94,
        });
        places.push({name,point:project(...location),node,category});
      };
      if(scope===national) {
        for(const [name,lon,lat] of provinceLabels) add(name,[lon,lat],'province');
        for(const [name,lon,lat] of contextLabels) add(name,[lon,lat],'context');
      } else {
        for(const rec of labels) add(shortName(rec.name),rec.center,rec.code);
      }
      backgroundLabels.replaceChildren(...places.map(item=>item.node));
    }
    function drawMarkers() {
      prepareLabels();
      const occupied=[], points=[], retained=new Set();
      const overlaps=box=>occupied.some(a=>box[0]<a[2]+3 && box[2]>a[0]-3 && box[1]<a[3]+3 && box[3]>a[1]-3);
      function positionPin(rec, active) {
        const pin=getPin(rec);
        retained.add(rec.code);
        const [x,y]=toScreen(...pin.point);
        const shown=inScreen(x,y,4) && (active || !points.some(p=>Math.hypot(p[0]-x,p[1]-y)<11));
        visible(pin.group,shown);
        if (!shown) return;
        points.push([x,y]);
        pin.group.setAttribute('transform','translate('+x+' '+y+')');
        if(pin.active!==active) {
          pin.active=active;pin.label=active?rec.name:shortMarker(rec.name);
          const font=active?11.5:10.5;
          pin.width=pin.label.length*font+(active?12:0);pin.height=active?19:13;
          visible(pin.halo,active);visible(pin.backing,active);
          pin.dot.setAttribute('fill',active?'#ffe39f':'#e8c386');
          pin.name.textContent=pin.label;
          pin.name.setAttribute('fill',active?'#ffe2a7':'#f6d595');
          pin.name.setAttribute('font-size',font);pin.name.setAttribute('font-weight',active?'600':'500');
          pin.name.setAttribute('x',pin.width/2);pin.name.setAttribute('y',pin.height/2+.8);
          pin.backing.setAttribute('width',pin.width);pin.backing.setAttribute('height',pin.height);
        }
        const w=pin.width,h=pin.height;
        const positions=[[10,-h-3],[10,4],[-w-11,-h-3],[-w-11,4],[-w/2,-h-10]];
        let choice=positions.find(([dx,dy])=>x+dx>=4 && x+dx+w<=width-4 && y+dy>=3 && y+dy+h<height-4 && !overlaps([x+dx,y+dy,x+dx+w,y+dy+h]));
        if(!choice && active) choice=[Math.min(width-w-3,Math.max(3,x+6))-x,Math.max(3,y-h-6)-y];
        visible(pin.badge,Boolean(choice));
        if(choice) {
          const [dx,dy]=choice;
          pin.badge.setAttribute('transform','translate('+dx+' '+dy+')');
          occupied.push([x+dx,y+dy,x+dx+w,y+dy+h]);
        }
      }
      const inScope = rec=>scope===national || rec.code===scope || api.ancestors(rec.code).some(a=>a.code===scope);
      const chosen=api.get(selected);
      if(chosen && chosen.code!==national && inScope(chosen)) positionPin(chosen,true);
      for(const rec of featured) if(rec.code!==selected && rec.code!==scope && inScope(rec)) positionPin(rec,false);
      for(const [code,pin] of pins) if(!retained.has(code)){pin.group.remove();pins.delete(code);}
      for(const place of places) {
        const [x,y]=toScreen(...place.point);
        const size=place.category==='province'?(width<480?9.2:11):place.category==='context'?9.2:10;
        const w=place.name.length*(size+1),box=[x-w/2,y-size/2,x+w/2,y+size/2];
        const shown=place.category!==selected && inScreen(x,y,14) && !overlaps(box) && !points.some(p=>Math.abs(x-p[0])<w/2+6 && Math.abs(y-p[1])<size/2+4);
        visible(place.node,shown);
        if(shown){
          if(place.size!==size){place.node.setAttribute('font-size',size);place.size=size;}
          place.node.setAttribute('transform','translate('+x+' '+y+')');occupied.push(box);
        }
      }
    }
    function updateTransform() {
      if(viewFrame || destroyed) return;
      viewFrame=requestAnimationFrame(()=>{
        viewFrame=0;
        if(destroyed)return;
        const transform='translate('+tx+' '+ty+') scale('+scale+')';
        world.setAttribute('transform',transform);
        terrainImage.setAttribute('transform',transform);
        drawMarkers();
        notifyView();
      });
    }
    function drawSelection() {
      focusOutline.replaceChildren();
      const path = geometry.paths[selected];
      if (!path || selected===national) return;
      focusOutline.append(svgNode('path',{d:path,class:'map-ink',fill:colored?'none':'#d7b778','fill-opacity':.53,stroke:'#f0d394','stroke-width':1.15,'fill-rule':'evenodd'}));
    }
    const areaCache=new Map(), provincialLines=svgNode('g');
    for(const rec of provinces) {
      provincialLines.append(svgNode('path',{d:geometry.paths[rec.code],fill:'none',stroke:'#bad0d6','stroke-opacity':.62,'stroke-width':.78,class:'map-ink'}));
    }
    outlines.append(svgNode('path',{d:geometry.rivers,fill:'none',stroke:'#82b7cc','stroke-opacity':.55,'stroke-width':.46,class:'map-ink'}),provincialLines);
    for(const entry of geometry.lines) outlines.append(svgNode('path',{d:entry[1],fill:'none',stroke:'#c0ced1','stroke-opacity':.72,'stroke-width':.85,class:'map-ink'}));
    let mountedAreas=[];
    function makeArea(rec, mode, interactive) {
      const d=geometry.paths[rec.code];
      if(!d) return null;
      const key=rec.code+'-'+mode+'-'+interactive;
      let path=areaCache.get(key);
      if(!path){
        path=svgNode('path',{d,stroke:mode==='province'?'#b0c5cc':'#abc4ce','stroke-opacity':mode==='province'?.70:.53,'fill-rule':'evenodd',class:interactive?'atlas-area':'map-ink'});
        if(interactive){
          path.setAttribute('data-adcode',rec.code);
          path.setAttribute('aria-label',rec.name);
          path.append(svgNode('title',{},rec.name));
        }
        areaCache.set(key,path);
      }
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
      path.setAttribute('fill',fill);
      path.setAttribute('fill-opacity',opacity);
      path.setAttribute('stroke-width',mode==='province'?.83:(scope===national?.38:.8));
      return path;
    }
    function drawGeography() {
      const next=[];
      const add=(rec,mode,active)=>{const path=makeArea(rec,mode,active);if(path)next.push(path);};
      for(const rec of provinces) add(rec,'province',scope===national);
      if(scope===national) {
        for(const rec of nationalAreas) add(rec,'city',true);
        labels=[];
      } else {
        const region=api.get(scope);labels=api.children(scope);
        if(region.level==='city') {
          for(const rec of api.children(region.parent)) if(rec.code!==scope) add(rec,'city',false);
        }
        for(const rec of labels) add(rec,rec.level,true);
        if(!labels.length) add(region,region.level,true);
      }
      if(next.length!==mountedAreas.length || next.some((path,i)=>path!==mountedAreas[i])){
        areas.replaceChildren(...next);mountedAreas=next;
      }
      visible(provincialLines,scope===national);
      drawSelection();drawInset();drawMarkers();
    }
    function loadScope() {
      const record=api.get(scope),version=++scopeVersion;
      scopeNeedsRetry=false;
      canvas.setAttribute('aria-label','中国行政区划交互地图');
      drawGeography();
      if(scope===national || labels.every(rec=>geometry.paths[rec.code]))return Promise.resolve();
      return ensure(record.code.slice(0,2)+'0000').then(()=>{
        if(version===scopeVersion && !destroyed)drawGeography();
      }).catch(()=>{
        if(version===scopeVersion && !destroyed){
          scopeNeedsRetry=true;
          canvas.setAttribute('aria-label','地区边界加载失败，可重新选择地区');
        }
      });
    }
    const pointers = new Map();
    let tap = null, lastTap = null, twoFinger = null;
    let lastWheelTime = -Infinity, wheelFromMap = false, wheelTimer = 0;
    function releaseWheelCapture() {
      document.removeEventListener('wheel', continueWheelOutside, true);
      clearTimeout(wheelTimer);
      wheelTimer = 0;
    }
    function cancelGesture() {
      releaseWheelCapture();
      lastWheelTime = -Infinity;
      wheelFromMap = false;
      const captured = [...pointers.keys()];
      pointers.clear(); tap = null; lastTap = null; twoFinger = null;
      for (const id of captured) {
        if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      }
    }
    function fitScope() {
      cancelGesture();
      fit();
    }
    function setScope(code) {
      const record = api.get(code);
      if (!record) return;
      const next = record.level === 'county' ? record.parent : record.code;
      if (next === scope) {
        fitScope();
        return scopeNeedsRetry ? loadScope() : Promise.resolve();
      }
      scope = next;
      fitScope();
      options.onScope?.(api.get(scope));
      return loadScope();
    }
    function select(code, preferences = {}) {
      const record = api.get(code);
      if (!record) return;
      const changed = record.code !== selected;
      selected = record.code;
      if (preferences.drill) {
        const next = record.level === 'county' ? record.parent : record.code;
        if (changed && next === scope) drawSelection();
        return setScope(selected);
      }
      if (changed) { drawSelection(); drawMarkers(); }
    }
    function choose(code, drill = false) {
      const record = api.get(code);
      if (!record) return;
      select(code, {drill});
      options.onSelect?.(record);
    }
    function zoomAt(factor, x = width / 2, y = height / 2, nextX = x, nextY = y) {
      if (!Number.isFinite(factor) || factor <= 0) return;
      const minimum = fitScale();
      const next = Math.max(minimum, Math.min(minimum * maxZoom, scale * factor));
      if (factor < 1 && next <= minimum * 1.0000001) { fit(); return; }
      const ratio = next / scale;
      boundedMove(nextX - (x - tx) * ratio, nextY - (y - ty) * ratio, next);
    }
    let initialFrame = true;
    function resize() {
      const rect = container.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      if (!initialFrame && width === rect.width && height === rect.height) return;
      const ratio = scale / fitScale();
      const worldX = (width / 2 - tx) / scale, worldY = (height / 2 - ty) / scale;
      width = rect.width; height = rect.height;
      canvas.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      if (initialFrame) { fit(); initialFrame = false; }
      else {
        const next = fitScale() * ratio;
        boundedMove(width / 2 - worldX * next, height / 2 - worldY * next, next);
      }
      drawInset();
    }
    function viewportPoint(event) {
      const r = canvas.getBoundingClientRect();
      return {x: event.clientX - r.left, y: event.clientY - r.top};
    }
    function touchPair(event) {
      // TouchEvent gives both positions in the same sample, even when the fingers
      // land on different district paths. Successive pointermoves do not.
      const touches = Array.from(event.touches).filter(touch => canvas.contains(touch.target));
      if (touches.length !== 2) return null;
      const [a, b] = touches.sort((a, b) => a.identifier - b.identifier);
      return {
        a, b,
        x: (a.clientX + b.clientX) / 2,
        y: (a.clientY + b.clientY) / 2,
        span: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
      };
    }
    function startTwoFinger(event) {
      const pair = touchPair(event);
      twoFinger = pair ? {start: pair, previous: pair, mode: null, firstMotion: null} : null;
    }
    function recognizeTwoFinger(gesture, pair) {
      const start = gesture.start;
      const dxA = pair.a.clientX - start.a.clientX, dxB = pair.b.clientX - start.b.clientX;
      const dyA = pair.a.clientY - start.a.clientY, dyB = pair.b.clientY - start.b.clientY;
      const centerTravel = Math.hypot(pair.x - start.x, pair.y - start.y);
      const spread = Math.abs(pair.span - start.span);
      const travelA = Math.hypot(dxA, dyA);
      const travelB = Math.hypot(dxB, dyB);
      // Parallel fingers can travel at different speeds during a diagonal drag.
      const aligned = dxA * dxB + dyA * dyB > .5 * travelA * travelB;
      if (Math.min(travelA, travelB) >= 2 && centerTravel >= 4 && aligned) return 'pan';
      if (spread < Math.max(7, start.span * .025) || spread < centerTravel * 1.15) return null;
      if (Math.min(travelA, travelB) >= 2) return 'pinch';
      // A stationary finger can anchor a pinch. Briefly wait for the other
      // contact to catch up before interpreting an asynchronous swipe as one.
      const now = performance.now();
      gesture.firstMotion ??= now;
      return now - gesture.firstMotion >= 70 ? 'pinch' : null;
    }
    canvas.addEventListener('touchstart', startTwoFinger, {passive:true});
    canvas.addEventListener('touchmove', event => {
      if (!twoFinger) return;
      const pair = touchPair(event);
      if (!pair) return;
      const from = twoFinger.previous;
      const intent = recognizeTwoFinger(twoFinger, pair);
      if (intent) {
        twoFinger.mode = intent;
        twoFinger.start = pair;
        twoFinger.firstMotion = null;
      }
      if (!twoFinger.mode) return;
      if (twoFinger.mode === 'pan') {
        boundedMove(tx + (pair.x - from.x), ty + (pair.y - from.y), scale);
      } else if (from.span > 1 && pair.span > 1) {
        const rect = canvas.getBoundingClientRect();
        zoomAt(pair.span / from.span, from.x - rect.left, from.y - rect.top,
          pair.x - rect.left, pair.y - rect.top);
      }
      twoFinger.previous = pair;
    }, {passive:true});
    canvas.addEventListener('touchend', startTwoFinger, {passive:true});
    canvas.addEventListener('touchcancel', startTwoFinger, {passive:true});
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      const point = {x: event.clientX, y: event.clientY};
      pointers.set(event.pointerId, point);
      canvas.setPointerCapture(event.pointerId);
      if (pointers.size === 1) {
        tap = {...point, code: event.target.closest('[data-adcode]')?.getAttribute('data-adcode')};
      } else {
        tap = null; lastTap = null;
      }
    });
    canvas.addEventListener('pointermove', event => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const point = {x: event.clientX, y: event.clientY};
      pointers.set(event.pointerId, point);
      if (pointers.size !== 1) return;
      const anchor = tap || previous;
      const dx = point.x - anchor.x, dy = point.y - anchor.y;
      if (tap && Math.hypot(dx, dy) <= 5) return;
      tap = null; lastTap = null;
      boundedMove(tx + dx, ty + dy, scale);
    });
    function release(event) {
      if (!pointers.delete(event.pointerId)) return;
      const activation = tap;
      tap = null;
      if (event.type !== 'pointerup') { lastTap = null; return; }
      if (!activation?.code || pointers.size) return;
      const point = {x: event.clientX, y: event.clientY}, now = performance.now();
      if (Math.hypot(point.x - activation.x, point.y - activation.y) > 5) return;
      const twice = lastTap?.code === activation.code && now - lastTap.time < 430
        && Math.hypot(lastTap.x - point.x, lastTap.y - point.y) < 16;
      lastTap = twice ? null : {...point, code: activation.code, time: now};
      choose(activation.code, twice);
    }
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', event => {if (event.target === canvas) release(event);});
    window.addEventListener('blur', cancelGesture);
    // Pointer taps are handled above. Keyboard/assistive activations may send only click.
    canvas.addEventListener('click', event => {
      if (event.detail !== 0 || event.pointerType) return;
      const code = event.target.closest('[data-adcode]')?.getAttribute('data-adcode');
      if (code) choose(code);
    });
    // Wheel events have no cross-browser gesture-end event. Keep consecutive
    // samples with their starting surface, even if Chrome retargets a sample.
    const wheelIdleMs = 180;
    function trackWheelOrigin(event) {
      if (event.timeStamp - lastWheelTime > wheelIdleMs) {
        wheelFromMap = gestureSurface.contains(event.target);
      }
      lastWheelTime = event.timeStamp;
      if (wheelFromMap) {
        if (!wheelTimer) document.addEventListener('wheel', continueWheelOutside, {passive:false, capture:true});
        clearTimeout(wheelTimer);
        wheelTimer = setTimeout(releaseWheelCapture, wheelIdleMs);
      } else if (wheelTimer) {
        releaseWheelCapture();
      }
    }
    function continueWheelOutside(event) {
      if (!gestureSurface.contains(event.target)) handleMapWheel(event);
    }
    function handleMapWheel(event) {
      if (!wheelFromMap) return;
      // Consume the entire gesture, including momentum after the map reaches an edge.
      if (event.cancelable) event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1;
      if (event.ctrlKey) {
        if (!event.deltaY) return;
        const delta = Math.max(-180, Math.min(180, event.deltaY * unit));
        const point = viewportPoint(event);
        zoomAt(Math.exp(-delta * .009), point.x, point.y);
        return;
      }
      boundedMove(tx - event.deltaX * unit, ty - event.deltaY * unit, scale);
    }
    window.addEventListener('wheel', trackWheelOrigin, {passive:true, capture:true});
    gestureSurface.addEventListener('wheel', handleMapWheel, {passive:false, capture:true});
    canvas.addEventListener('keydown', event => {
      if (event.key === 'Enter' || event.key === ' ') {
        const code = event.target.closest('[data-adcode]')?.getAttribute('data-adcode');
        if (code) { event.preventDefault(); choose(code, event.shiftKey); }
      } else if (['+','=','-','Home'].includes(event.key)) {
        event.preventDefault();
        if (event.key === 'Home') setScope(national);
        else zoomAt(event.key === '-' ? 1 / 1.35 : 1.35);
      }
    });
    const observer = new ResizeObserver(resize); observer.observe(container);
    resize();loadScope();
    return {
      select, drill:setScope, reset:()=>setScope(national), fitScope, zoomBy:factor=>zoomAt(factor),
      setValues(values) { colored=values;drawGeography(); },
      getScope:()=>api.get(scope),
      destroy(){
        destroyed=true;cancelGesture();
        window.removeEventListener('blur',cancelGesture);
        window.removeEventListener('wheel',trackWheelOrigin,true);
        gestureSurface.removeEventListener('wheel',handleMapWheel,true);
        cancelAnimationFrame(viewFrame);observer.disconnect();canvas.remove();
      },
    };
  };
})();
