'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const glyphs = {
    map:'<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2zM9 3v15m6-12v15"/>',
    book:'<path d="M3 5c3-1 6-.8 9 1.2C15 4.2 18 4 21 5v14c-3-1-6-.8-9 1.2C9 18.2 6 18 3 19zM12 6.2v14"/>',
    search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
    layers:'<path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
    chevron:'<path d="m6 9 6 6 6-6"/>',right:'<path d="m9 5 7 7-7 7"/>',
    target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
    compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2.5 5.5L8 16l2.5-5.5z"/>',
    chart:'<path d="M10 3a9 9 0 1 0 11 11h-11z"/><path d="M13 2v9h9a10 10 0 0 0-9-9z"/>',
    info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.5"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    scan:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="9" r="3"/><path d="M7 17c1-4 9-4 10 0"/>',
    scroll:'<path d="M8 4h11l2 2v3h-4V6c0-3-5-3-5 0v11c0 2-1 3-3 3H5c-2 0-3-1-3-3v-2h6v2c0 1.5 1 3 2 3M12 10h4m-4 3h3"/>',
    spark:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>',
    x:'<path d="m5 5 14 14m0-14L5 19"/>',pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2.5"/>',
    person:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2c0-7 16-7 16 0v2"/>',
    temple:'<path d="m2 9 10-6 10 6H2zm2 11h16M6 11v6m4-6v6m4-6v6m4-6v6"/>',
  };
  const icon = name => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">'+(glyphs[name]||'')+'</svg>';
  document.querySelectorAll('i[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));
  const geo = window.AtlasGeo, profiles = window.atlasProfiles || {}, population = window.atlasPop || {};
  const heights = window.atlasHeights || {}, catalogue=window.atlasCulture || {projects:[],people:[]};
  const COUNTRY='100000', DEFAULT='222400';
  const quick = [['222400','延边'],['532900','大理'],['422800','恩施'],['522600','黔东南'],['653100','喀什']];
  const colorMap={'汉族':'#487ca3','朝鲜族':'#c29651','满族':'#7b9580','土家族':'#927c9d','苗族':'#ab7c68','壮族':'#759667','维吾尔族':'#b5725c','藏族':'#8c7d9e','白族':'#7b9da9','回族':'#5e9294','侗族':'#bc9c70','彝族':'#b2914e'};
  const color = name => colorMap[name] || (/其他|其余|未识别/.test(name)?'#b5b8b1':['#8399b0','#b393a3','#74978e','#b58f77','#879766'][Array.from(name).reduce((n,c)=>n+c.charCodeAt(0),0)%5]);
  const sourceURL = pair=>pair && /^https?:\/\//.test(pair[1]) ? '<a class="source-link" target="_blank" rel="noopener noreferrer" href="'+escape(pair[1])+'">'+escape(pair[0])+'</a>' : '';
  const prefix = rec=>geo.ancestors(rec.code).filter(r=>r.level!=='country').map(r=>r.name).join(' · ');
  const levelName={country:'全国',province:'省级',city:'地市级',county:'县级'};
  const asPct = x => x>0&&x<.01?'＜0.01%':Number(x).toLocaleString('zh-CN',{maximumFractionDigits:2})+'%';
  const concise = name => name.replace(/（([^（）]+)）$/,' · $1');
  const native=window.HTMLDialogElement && $('sheet').showModal;
  let current, map, stories=[], pop=null, chartGroups=[], currentHeight, queryIndex=-1, matches=[], layerGroup=null;
  const sheet=$('sheet'), sheetBody=$('sheet-content');
  const indexed = {projects:new Map(),people:new Map()};
  const landmarks=new Map();
  for(const [code,rows] of Object.entries(window.atlasMonuments||{})){
    const region=geo.get(code);if(!region)continue;
    for(const place of [region,...geo.ancestors(code).filter(r=>r.level!=='country')]){
      if(!landmarks.has(place.code))landmarks.set(place.code,[]);
      landmarks.get(place.code).push(...rows);
    }
  }
  for(const key of ['projects','people']) {
    for(const row of catalogue[key]) {
      const place=geo?.get(row[0]); if(!place) continue;
      const lineage=[place,...geo.ancestors(place.code).filter(r=>r.level!=='country')];
      for(const region of lineage) {
        if(!indexed[key].has(region.code))indexed[key].set(region.code,[]);
        indexed[key].get(region.code).push(row);
      }
    }
  }
  function dialog(title,html) {
    $('sheet-title').textContent=title;sheetBody.innerHTML=html;
    if(!sheet.open) {if(native)sheet.showModal();else sheet.setAttribute('open','');}
    sheet.scrollTop=0;
  }
  function close(){if(native && sheet.open)sheet.close();else sheet.removeAttribute('open');}
  $('sheet-close').onclick=close;
  sheet.addEventListener('click',e=>{if(e.target===sheet){const b=sheet.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();}});
  const allPop={};
  for(const [code,p] of Object.entries(population))allPop[code==='national'?COUNTRY:code]=p;
  for(const [code,p] of Object.entries(profiles)){
    if(p.pop && (!allPop[code]||p.pop.year>allPop[code].year||(allPop[code].groups.length<=2&&p.pop.groups.length>2)))allPop[code]=p.pop;
  }
  const preferredPop=(code)=>allPop[code]||null;
  function searchResultButton(rec,i) {
    return '<button role="option" data-pick="'+escape(rec.code)+'" id="result-'+i+'" aria-selected="false"><span>'+escape(rec.name)+'</span><small>'+escape(prefix(rec)||levelName[rec.level])+'</small></button>';
  }
  function search(value) {
    const box=$('search-results');queryIndex=-1;
    matches=value.trim()?geo.search(value,14):[];
    box.innerHTML=matches.length?matches.map(searchResultButton).join(''):'<div class="empty" style="padding:8px">未找到匹配地区</div>';
    box.hidden=!value.trim();$('search').setAttribute('aria-expanded',String(!box.hidden));$('search').removeAttribute('aria-activedescendant');
  }
  function clearSearch(){matches=[];queryIndex=-1;$('search-results').hidden=true;$('search').setAttribute('aria-expanded','false');$('search').removeAttribute('aria-activedescendant');}
  $('search').oninput=e=>search(e.target.value);
  $('search').onfocus=e=>{if(e.target.value)search(e.target.value);};
  $('search').onkeydown=e=>{
    if(e.key==='Escape'){clearSearch();return;}
    if(!matches.length)return;
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();queryIndex=(queryIndex+(e.key==='ArrowDown'?1:-1)+matches.length)%matches.length;
      $('search-results').querySelectorAll('[role=option]').forEach((n,i)=>n.setAttribute('aria-selected',String(i===queryIndex)));$('search').setAttribute('aria-activedescendant','result-'+queryIndex);$('result-'+queryIndex)?.scrollIntoView({block:'nearest'});}
    if(e.key==='Enter'){e.preventDefault();choose(matches[Math.max(0,queryIndex)].code,true);}
  };
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.search-box'))clearSearch();});
  document.addEventListener('keydown',e=>{if(e.key==='/'&&!sheet.open&&!['INPUT','TEXTAREA','SELECT'].includes(document.activeElement.tagName)){e.preventDefault();$('search').focus();}});
  function choose(code, drill=false, fromMap=false, updateHash=true) {
    const rec=geo.get(code);if(!rec)return;
    const changed=rec.code!==current?.code;
    current=rec;clearSearch();$('search').value='';close();
    if(!fromMap)map?.select(code,{drill});
    if(updateHash && location.hash!=='#area='+rec.code){
      history.pushState({atlasScope:map.getScope().code},'','#area='+rec.code);
    }
    if(changed)render();
    scopeLabel();
  }
  function scopeLabel(record) {
    const scope=record||map?.getScope();
    if(!scope)return;
    $('map-heading').textContent=scope.code===COUNTRY?'全国地图':scope.name+'地图';
    $('map-reset').hidden=scope.code===COUNTRY;
    const focusScope=current.level==='county'?current.parent:current.code;
    $('focus-map').hidden=focusScope===scope.code;
    $('focus-map').querySelector('span').textContent=current.level==='city'?'展开县区地图':'定位到地图';
  }
  function rememberScope(){
    const code=map?.getScope().code;
    if(code && history.state?.atlasScope!==code){
      history.replaceState({...history.state,atlasScope:code},'');
    }
  }
  function viewControls({zoom,canZoomIn,canZoomOut,canFit}){
    const value=Math.round(zoom*100)+'%';
    if($('map-zoom-value').textContent!==value)$('map-zoom-value').textContent=value;
    $('map-minus').disabled=!canZoomOut;
    $('map-plus').disabled=!canZoomIn;
    $('map-fit').disabled=!canFit;
  }
  function regionData(key,code) {
    const rows=indexed[key].get(code)||[];
    // Prefer projects recorded at this geographic level, then show projects from its counties.
    return [...rows.filter(row=>row[0]===code),...rows.filter(row=>row[0]!==code)];
  }
  function storyRecords(){
    const result=[...(profiles[current.code]?.stories||[])];
    const projects=regionData('projects',current.code),people=regionData('people',current.code);
    const localSites=landmarks.get(current.code)||[];
    const seen = new Set();
    const siteStories=[];
    for(const [title,period,type,place,url] of localSites){
      if(seen.has(title))continue;
      seen.add(title);
      const parts=[place+'的'+title+'已列入全国重点文物保护单位名录。'];
      if(period)parts.push('名录记载的年代为'+period+'。');
      if(type)parts.push('类别为'+type+'。');
      siteStories.push({kind:'历史遗迹',title,body:parts.join(''),source:['全国重点文物保护单位名录 · '+title,url]});
      if(siteStories.length>=10)break;
    }
    if(!result.length && siteStories.length)result.push(siteStories.shift());
    for(let i=0;i<Math.max(projects.length,people.length) && result.length<32;i++){
      const project=projects[i];
      if(project && !seen.has(project[2])){seen.add(project[2]);const [,id,title,category,year,place]=project;
        result.push({kind:category==='民间文学'?'民间文学':'地方非遗',title:concise(title),body:place+'申报的“'+title+'”于'+(year||'公布当')+'年列入国家级非物质文化遗产代表性项目名录，类别为'+category+'。项目档案收录了它的流传地区与传承情况。',source:['中国非物质文化遗产网 · '+title,'https://www.ihchina.cn/project_details/'+id+'.html']});
      }
      const person=people[i];
      if(person && !seen.has(person[2])){seen.add(person[2]);const [,id,title,craft,year,place]=person;
        result.push({kind:'代表人物',title,body:title+'是“'+craft+'”的国家级代表性传承人。'+(year?year+'年公布，':'')+'名录所载申报地区或单位为'+place+'。',source:['中国非物质文化遗产网 · '+title,'https://www.ihchina.cn/ccr_detail/'+id+'.html']});
      }
    }
    if(siteStories.length)result.splice(Math.min(result.length,3),0,...siteStories);
    if(!profiles[current.code]?.stories?.length && result.length>2){
      const personIndex=result.findIndex(s=>s.kind==='代表人物');
      if(personIndex>1)result.splice(1,0,result.splice(personIndex,1)[0]);
    }
    return result;
  }
  function tagsForRegion(p){
    if(p?.tags?.length)return p.tags.slice(0,5);
    const sites=(landmarks.get(current.code)||[]).slice(0,2).map(row=>row[0]);
    const names=new Set([...sites,...regionData('projects',current.code).map(r=>r[2].match(/（(.+)）$/)?.[1]||r[2])]);
    if(names.size<3){
      for(const row of regionData('projects',current.code)){
        if(names.size>=3)break;
        names.add(row[3]);
      }
    }
    if(names.size<3){
      const local=preferredPop(current.code);
      if(local){
        for(const [name,percent] of local.groups){
          if(names.size>=3)break;
          if(percent>=1 && name.endsWith('族') && !/其他|合计/.test(name))names.add(name+' '+asPct(percent));
        }
      }
    }
    if(names.size<3){
      const designation=current.name.endsWith('自治县')?'民族自治县':current.name.endsWith('自治旗')?'民族自治旗':current.name.endsWith('自治州')?'民族自治州':current.level==='county'&&current.name.endsWith('市')?'县级市':null;
      if(designation)names.add(designation);
      for(const place of [...geo.ancestors(current.code)].reverse()){
        if(names.size>=3)break;
        if(place.level!=='country')names.add(place.name);
      }
      if(names.size<3)names.add(levelName[current.level]+'行政区');
    }
    return [...names].slice(0,4);
  }
  function render(){
    const c=current.code,p=profiles[c];
    document.title=current.name+' · 方域人文图谱';
    $('region-name').textContent=current.name;
    $('region-path').innerHTML=icon('pin')+escape(prefix(current)||'中国')+'<span> / </span>'+escape(levelName[current.level]+'档案');
    const covers={'2224':'yanbian','5329':'dali','4228':'enshi','5226':'qiandongnan','6531':'kashgar'};
    const cover=covers[c.slice(0,4)],header=$('region-head');
    header.classList.toggle('other-region',!cover);
    if(cover)header.style.setProperty('--region-image','url("assets/'+cover+'.webp")');else header.style.removeProperty('--region-image');
    const tags=tagsForRegion(p);
    $('tags').innerHTML=tags.map(t=>'<button class="tag" data-action="tag-source" title="查看标签依据">'+escape(t)+'</button>').join('')||'<small class="muted">本地标签待收录</small>';
    $('quick-places').innerHTML=quick.map(([code,name])=>'<button class="place '+(c===code?'chosen':'')+'" data-quick="'+code+'">'+escape(name)+'</button>').join('');
    pop=preferredPop(c);renderPopulation();renderPhysical();renderTopic();
    $('pop-heading').textContent=pop?.basis.includes('族裔')?'族裔构成':'民族构成';
    $('population-source').innerHTML=pop?'<button class="stat-source" data-action="all-pop">'+icon('book')+'<span>'+escape(pop.source[0])+'</span>'+icon('right')+'</button>':'';
    stories=storyRecords();$('story-list').innerHTML=stories.length?stories.slice(0,2).map(storyButton).join(''):'<div class="empty">尚未收录该地区的故事和人物。</div>';
    if(!stories.length){
      const ref=[...geo.ancestors(c)].reverse().find(r=>r.level!=='country'&&(profiles[r.code]?.stories?.length||indexed.projects.has(r.code)||indexed.people.has(r.code)||landmarks.has(r.code)));
      if(ref)$('story-list').insertAdjacentHTML('beforeend','<button class="small-chip" data-pick="'+ref.code+'">查看'+escape(ref.name)+'的文化资料</button>');
    }
    $('all-stories').hidden=!stories.length;$('all-stories').setAttribute('aria-label','查看全部地方故事与人物');
    const kids=geo.children(c);
    $('explore-children').innerHTML=icon('grid')+'<span>'+escape(kids.length?'浏览下辖地区（'+kids.length+'）':'浏览同级地区')+'</span>'+icon('right');
  }
  function renderPopulation(){
    $('pop-meta').textContent=pop?pop.year+' 年 · '+pop.basis:'本地统计';
    if(!pop){const parent=[...geo.ancestors(current.code)].reverse().find(r=>r.level!=='country'&&preferredPop(r.code));
      $('pop-body').innerHTML='<div class="empty">尚未收录该地区可核实的民族占比。'+(parent?'<br><button class="small-chip" data-pick="'+parent.code+'">查看'+escape(parent.name)+'统计</button>':'')+'</div>';return;}
    const ordered=pop.groups.filter(([,v])=>v>0).slice().sort((a,b)=>b[1]-a[1]);
    chartGroups=ordered.slice(0,ordered.length>5?3:ordered.length);
    if(ordered.length>5)chartGroups.push(['其他合计',ordered.slice(3).reduce((s,v)=>s+v[1],0)]);
    const chart=chartGroups.map(([name,value])=>'<span style="flex-grow:'+Number(value)+';background:'+color(name)+'" title="'+escape(name+' '+asPct(value))+'"></span>').join('');
    $('pop-body').innerHTML='<div class="stack" role="img" aria-label="'+escape(chartGroups.map(([n,v])=>n+asPct(v)).join('，'))+'">'+chart+'</div><div class="population-list">'+chartGroups.map(groupRow).join('')+'</div>'+(ordered.length>5?'<button class="population-more" data-action="all-pop">查看全部 '+ordered.length+' 类</button>':'');
  }
  function groupRow([name,value]){return '<button class="population-row" data-group="'+escape(name)+'" title="查看分布和统计详情"><span class="dot" style="background:'+color(name)+'"></span><span class="group-name">'+escape(name)+'</span><span class="percent">'+asPct(value)+'</span></button>';}
  function showPop(){dialog(current.name+' · 民族构成',pop?'<p class="muted">'+escape(pop.year+' 年 · '+pop.basis)+(pop.total?' · '+Number(pop.total).toLocaleString()+' 人':'')+'</p><div class="full-list">'+pop.groups.filter(([,v])=>v>0).map(groupRow).join('')+'</div><div class="source-sub">'+sourceURL(pop.source)+sourceURL(pop.dataSource)+'</div>':'<p>尚未收录该地区的公开统计。</p>');}
  function renderPhysical(){
    currentHeight=heights[current.code]||[...geo.ancestors(current.code)].reverse().map(r=>heights[r.code]).find(Boolean)||heights.national;
    const h=currentHeight, prov=current.code.slice(0,2);
    const areas=[['50','51','52','53'],['54','61','62','63','64','65'],['11','12','13','14','15','37','41','42','43'],['31','32','33','34','35','36','44','45','46']];
    const section=areas.findIndex(group=>group.includes(prov));
    const img='assets/portraits'+(section>=0?'-'+(section+1):'')+'.webp';
    const figures=['男性','女性'].map((label,i)=>'<figure class="portrait"><div class="portrait-photo" role="img" aria-label="AI 创作的'+label+'人物示意" style="background-image:url('+img+');background-position:'+(i?'right':'left')+' 35%"></div><figcaption>'+label+'示意</figcaption></figure>').join('');
    const data=h?'<div class="height-head">平均身高</div><div class="height-note">'+escape(h.area+(h.area!==current.name?'参考':'实测'))+' · '+escape(h.age)+'</div>'+[['男',h.male],['女',h.female]].map(([sex,value])=>'<div class="height-value">'+sex+' <strong>'+Number(value).toFixed(1)+'</strong><span class="unit">cm</span></div>').join(''):'<div class="height-note">暂无实测资料</div>';
    $('physical-body').innerHTML='<div class="face-grid">'+figures+'<div class="height-box">'+data+'</div></div><p class="figure-note">画像为虚构人物，多地共用，不能代表当地统计平均脸。'+(h?' <button data-action="height-source">'+h.year+' 年身高来源</button>':'')+'</p>';
  }
  function storyButton(s,i){
    const person=s.kind==='代表人物';
    const useIllustration=(s.title.includes('六顶山')||s.title.includes('金明春'));
    const thumb=useIllustration?'<span aria-hidden="true" class="story-art '+(person?'person':'')+'"></span>':'<span class="story-icon '+(person?'person':'')+'">'+icon(person?'person':'temple')+'</span>';
    return '<button class="story" data-story="'+i+'">'+thumb+'<span class="story-main"><span class="story-kind">'+escape(s.kind)+'</span><span class="story-name">'+escape(s.title)+'</span><span class="story-desc">'+escape(s.body)+'</span></span>'+icon('right')+'</button>';
  }
  function showStory(i){
    const s=stories[i];if(!s)return;
    dialog(s.title,'<p class="article-kicker">'+escape(current.name+' · '+s.kind)+'</p><p class="article-intro">'+escape(s.body)+'</p>'+sourceURL(s.source)+'<button class="small-chip" data-action="stories">返回本地条目</button>');
  }
  function showStories(){const intro=profiles[current.code]?.intro;dialog(current.name+' · 地方条目',(intro?'<p>'+escape(intro)+'</p>':'')+stories.map(storyButton).join(''));}
  function showTagSources(){
    const sources=profiles[current.code]?.tagSources || regionData('projects',current.code).slice(0,4).map(row=>['中国非物质文化遗产网 · '+row[2],'https://www.ihchina.cn/project_details/'+row[1]+'.html']);
    if(!profiles[current.code]?.tagSources){for(const site of (landmarks.get(current.code)||[]).slice(0,2))sources.push(['全国重点文物保护单位名录 · '+site[0],site[4]]);if(preferredPop(current.code)?.source)sources.push(preferredPop(current.code).source);sources.push(mapSource);}
    dialog('地区标签', '<div class="chip-row">'+tagsForRegion(profiles[current.code]).map(t=>'<span class="small-chip">'+escape(t)+'</span>').join('')+'</div><h3>本地资料</h3>'+sources.map(sourceURL).join(''));
  }
  const mapSource=['国家地理信息公共服务平台 · 天地图行政区划','https://cloudcenter.tianditu.gov.cn/administrativeDivision/'];
  const reliefSource=['Natural Earth · Gray Earth 地形晕渲','https://www.naturalearthdata.com/downloads/50m-raster-data/50m-gray-earth/'];
  const generalPop=['国家统计局 · 中国人口普查年鉴','https://www.stats.gov.cn/sj/pcsj/rkpc/7rp/zk/indexch.htm'];
  function mapCredits(){dialog('地图资料','<p>行政边界来自天地图 2026 年 10 月版。全国视图默认以地市为选择单位，直辖市和省直管县级地区按底图层级显示。县区边界随本地文件加载。</p>'+sourceURL(mapSource)+sourceURL(reliefSource)+'<p class="muted">地图用于人文资料定位。曾经调整辖区的统计采用资料发布时的范围。</p>');}
  function showSources(){
    const refs=[pop?.source,pop?.dataSource,currentHeight?.source,...(profiles[current.code]?.tagSources||[]),...stories.slice(0,4).map(s=>s.source)].filter(Boolean);
    const unique=[...new Map(refs.map(row=>[row[1],row])).values()];
    dialog('资料来源','<div class="sources-section"><h3>'+escape(current.name)+'的资料</h3>'+unique.map(sourceURL).join('')+'</div><h3>人口与身高</h3><p class="muted">民族构成取自公开普查、统计公报和地方年鉴。每项数据保留统计年份及常住或户籍口径。人口占比图层统一采用 2020 年七普常住人口。身高采用体育部门的分年龄组实测均值。</p>'+sourceURL(generalPop)+'<h3>文化与历史</h3>'+sourceURL(['中国非物质文化遗产网 · 国家级项目名录','https://www.ihchina.cn/project.html'])+sourceURL(['中国非物质文化遗产网 · 代表性传承人','https://www.ihchina.cn/representative.html'])+'<h3>地图与插图</h3>'+sourceURL(mapSource)+sourceURL(reliefSource)+'<p class="muted">黑白人物图、地区风景与故事插图均由 AI 创作。人物图描绘虚构个体，不作为统计样本或历史人物肖像。</p>');
  }
  function openIndex(code=COUNTRY){
    const parent=geo.get(code)||geo.get(COUNTRY);
    const children=geo.children(parent.code);
    const crumbs=[...geo.ancestors(parent.code),parent];
    dialog('地区索引','<div class="index-trail">'+crumbs.map(r=>'<button data-index="'+r.code+'">'+escape(r.name)+'</button>').join('')+'</div><input class="dialog-search" id="index-query" aria-label="搜索全国地区" placeholder="输入全国任意地名或区划代码"><p class="meta" id="index-caption"></p><div class="index-list" id="index-list"></div>');
    function entries(records){
      $('index-list').innerHTML=records.length?records.map(rec=>{const kids=geo.children(rec.code).length;
        return '<div class="index-row"><button class="index-name-btn" data-pick="'+rec.code+'">'+escape(rec.name)+' <small>'+escape(levelName[rec.level])+'</small></button>'+(kids?'<button class="index-drill" data-index="'+rec.code+'" aria-label="展开'+escape(rec.name)+'的下辖地区">'+kids+' 个地区 '+icon('right')+'</button>':'')+'</div>';}).join(''):'<p class="empty">未找到匹配地区</p>';
    }
    $('index-caption').textContent=parent.name+' · '+children.length+' 个下辖地区';entries(children);
    $('index-query').oninput=e=>{const q=e.target.value.trim();$('index-caption').textContent=q?'全国搜索结果':parent.name+' · '+children.length+' 个下辖地区';entries(q?geo.search(q,100):children);};
  }
  // Cross-region choropleths compare the same year and census denominator.
  const censusRows=new Map();
  const isCensus = p=>p?.year===2020 && /常住|七普/.test(p.basis) && !/户籍/.test(p.basis);
  for(const [c,p] of Object.entries(population))if(isCensus(p))censusRows.set(c,p);
  for(const [c,item] of Object.entries(profiles))if(isCensus(item.pop)&&(!censusRows.has(c)||censusRows.get(c).groups.length<item.pop.groups.length))censusRows.set(c,item.pop);
  const groups=[...new Set([...censusRows.values()].flatMap(row=>row.groups.map(([name])=>name)).filter(n=>n.endsWith('族')&&!n.startsWith('其他')))].sort((a,b)=>a.localeCompare(b,'zh'));
  function layerDialog(preselected){
    const val=preselected||layerGroup||'朝鲜族';
    dialog('地图图层','<div class="radio-set"><label><input type="radio" name="layer" value="explore" '+(!layerGroup&&!preselected?'checked':'')+'>地区浏览</label><label><input type="radio" name="layer" value="population" '+(layerGroup||preselected?'checked':'')+'>民族人口占比</label></div><label class="form-field">选择民族<select id="ethnic-select">'+groups.map(n=>'<option '+(n===val?'selected':'')+'>'+escape(n)+'</option>').join('')+'</select></label><p class="muted">按 2020 年七普常住人口比较。色阶表示该民族占当地人口的比例，蓝灰色表示缺少该层级的细分数据。</p><button class="primary-btn" id="apply-layer">应用图层</button>');
    $('ethnic-select').onchange=()=>sheetBody.querySelector('input[value="population"]').checked=true;
    $('apply-layer').onclick=()=>{setLayer(sheetBody.querySelector('input[name=layer]:checked')?.value==='population'?$('ethnic-select').value:null);close();};
  }
  function renderTopic(){
    const line=$('topic-value');line.hidden=!layerGroup;
    if(!layerGroup){line.textContent='';return;}
    const data=censusRows.get(current.code===COUNTRY?'national':current.code);
    const value=data?.groups.find(([n])=>n===layerGroup);
    line.textContent='地图图层 · 2020 年常住人口 · '+layerGroup+' '+(value?asPct(value[1]):data?'未单列':'暂无同口径数据');
  }
  function setLayer(group){
    layerGroup=group;renderTopic();
    if(!group){map.setValues(null);$('layer-label').textContent='地图图层';$('legend').innerHTML='<span class="key-dot"></span>精选地区<span class="key-active"></span>当前选中';return;}
    const values={};
    for(const [c,p] of censusRows){
      const entry=p.groups.find(([name])=>name===group);
      if(entry)values[c]=entry[1];
    }
    map.setValues(values);$('layer-label').textContent=group+'占比';$('legend').innerHTML='<span>'+escape(group)+'</span><span>0%</span><span class="scale-line"></span><span>100%</span>';
  }
  function groupDetails(name){
    if(!groups.includes(name)){showPop();return;}
    const row=pop?.groups.find(([n])=>n===name);
    dialog(name+' · 人口分布','<p>'+escape(current.name)+(row?'的'+escape(name)+'占比为 <strong>'+asPct(row[1])+'</strong>。':'')+'</p><p class="muted">'+escape(pop?.year+' 年 · '+pop?.basis)+'</p>'+sourceURL(pop?.source)+sourceURL(pop?.dataSource)+'<button id="show-ethnic-map" class="primary-btn">查看全国'+escape(name)+'占比图</button><p class="meta">地图统一采用 2020 年七普常住人口。</p>');
    $('show-ethnic-map').onclick=()=>{map.reset();setLayer(name);scopeLabel();close();};
  }
  $('layer-btn').onclick=()=>layerDialog();
  $('nav-index').onclick=()=>openIndex();$('nav-map').onclick=()=>{close();map.reset();scopeLabel();document.querySelector('.explorer').scrollIntoView({block:'nearest'});};
  $('explore-children').onclick=()=>openIndex(geo.children(current.code).length?current.code:current.parent);
  $('open-sources').onclick=showSources;$('foot-sources').onclick=showSources;$('map-source').onclick=mapCredits;$('all-stories').onclick=showStories;$('pop-info').onclick=showPop;
  $('map-fit').onclick=()=>map.fitScope();
  $('focus-map').onclick=()=>{
    map.drill(current.code);
    const stage=$('atlas-map'),rect=stage.getBoundingClientRect();
    if(rect.top<0 || rect.bottom>window.innerHeight)stage.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
  $('map-plus').onclick=()=>map.zoomBy(1.35);$('map-minus').onclick=()=>map.zoomBy(1/1.35);$('map-reset').onclick=()=>{map.reset();scopeLabel();};
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.pick)choose(b.dataset.pick,true);
    else if(b.dataset.quick){map.reset();choose(b.dataset.quick);}
    else if(b.dataset.index)openIndex(b.dataset.index);
    else if(b.hasAttribute('data-story'))showStory(Number(b.dataset.story));
    else if(b.dataset.group)groupDetails(b.dataset.group);
    else if(b.dataset.action==='all-pop')showPop();
    else if(b.dataset.action==='stories')showStories();
    else if(b.dataset.action==='tag-source')showTagSources();
    else if(b.dataset.action==='height-source' && currentHeight){const h=currentHeight;dialog('身高数据','<p>'+escape(h.area+' · '+h.year+' 年 · '+h.age)+'</p><p>男性均值 '+Number(h.male).toFixed(1)+' 厘米，女性均值 '+Number(h.female).toFixed(1)+' 厘米。</p>'+sourceURL(h.source));}
  });
  const hashCode=()=>new URLSearchParams(location.hash.slice(1)).get('area');
  if(!geo?.mount){$('atlas-map').textContent='地图文件加载失败，请刷新重试。';return;}
  current=geo.get(hashCode()||DEFAULT)||geo.get(DEFAULT);
  map=geo.mount($('atlas-map'),{
    selected:current.code,featured:quick.map(r=>r[0]),onView:viewControls,
    onSelect:record=>choose(record.code,false,true),
    onScope:record=>{scopeLabel(record);queueMicrotask(rememberScope);}
  });
  function restoreScope(){
    const saved=history.state?.atlasScope;
    const target=(saved && geo.get(saved)?.code) || (hashCode()?current.code:COUNTRY);
    map.drill(target);
    rememberScope();
  }
  if(hashCode() || history.state?.atlasScope)restoreScope();else rememberScope();
  addEventListener('popstate',()=>{
    choose(geo.get(hashCode()||DEFAULT)?.code||DEFAULT,false,false,false);
    restoreScope();
  });
  render();scopeLabel();
})();
