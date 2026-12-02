import './style.css';
import {Player,chapters,library,rates,type Mode,type Preset} from './player';
import {type LoopMode} from './logic';
import {setupPwa} from './pwa';
import {LyricsFollower} from './lyrics';
import {LyricFeedback} from './lyric-feedback';
import {shouldReduceEffects} from './lyric-motion';
import {loopIcon,loopNames} from './loop-icons';
import {lyricDepth,scrubValue} from './reading-view';
import {prepareAmbient} from './ambient';
if('scrollRestoration' in history)history.scrollRestoration='manual';
const svg=(s:string)=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+s+'</svg>';
const forward='<path d="M3.8 5.4c-.8-.5-1.8.1-1.8 1v11.2c0 .9 1 1.5 1.8 1l7-5.6c.7-.5.7-1.5 0-2Z"/><path transform="translate(9.5 0)" d="M3.8 5.4c-.8-.5-1.8.1-1.8 1v11.2c0 .9 1 1.5 1.8 1l7-5.6c.7-.5.7-1.5 0-2Z"/>';
const icons={play:svg('<path d="M7.4 3.3C6.3 2.7 5 3.5 5 4.8v14.4c0 1.3 1.3 2.1 2.4 1.5l12.7-7.2c1.2-.7 1.2-2.3 0-3Z"/>'),pause:svg('<rect x="6" y="3" width="4.5" height="18" rx="1.2"/><rect x="13.5" y="3" width="4.5" height="18" rx="1.2"/>'),prev:svg('<g transform="translate(24 0) scale(-1 1)">'+forward+'</g>'),next:svg(forward)};
document.querySelector('#app')!.innerHTML=`
 <div class="ambient" aria-hidden="true"><div class="ambient-field"><div class="ambient-scene"></div></div></div>
 <header class="app-header"><a class="brand" href="#main">听一遍</a><button id="more-open" aria-haspopup="dialog" aria-controls="more-settings" aria-label="更多设置">${svg('<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>')}</button></header>
 <main id="main" class="layout"><nav id="chapters" aria-label="作文章节"></nav><section class="reader" aria-labelledby="chapter-title"><h1 id="chapter-title" class="sr-only"></h1><div id="transcript" aria-label="英文原文"></div><details id="source-info"><summary>原文与模板说明</summary><p>只保留笔记已有英文。展示保留原模板；朗读使用中性占位词和一项备选，不添加作文事实。点击正文选句，可开启单句循环。短语与连接词单独归组，默认不进入主循环，可手动选择或单章循环。</p><div id="source-lines"></div></details><footer></footer></section></main>
 <section class="player-dock" aria-label="播放器"><div class="dock-inner"><div class="dock-top"><div class="seek-area"><div class="seek-track" aria-hidden="true"><span class="seek-fill"></span></div><span id="elapsed" aria-hidden="true"></span><span id="remaining" aria-hidden="true"></span><span id="total" class="sr-only"></span><input id="progress" type="range" min="0" max="1000" step="1" value="0" aria-label="播放进度"></div></div><div class="transport"><div class="main-controls"><button id="previous" aria-label="上一章">${icons.prev}</button><button id="play" aria-label="播放">${icons.play}</button><button id="next" aria-label="下一章">${icons.next}</button></div><button id="loop-button" aria-label="循环方式" aria-describedby="loop-toast">${loopIcon('all')}</button></div></div><span id="loop-toast" role="status" hidden></span></section>
 <p id="status" class="notice" role="status" aria-live="polite" hidden></p>
 <dialog id="more-settings"><div class="dialog-heading"><h2>更多设置</h2><button id="more-close" aria-label="关闭设置">✕</button></div><div class="settings-content"><fieldset><legend>聆听</legend><label>聆听方式<select id="preset">${library.presets.map(p=>'<option value="'+p.id+'">'+p.label+'</option>').join('')}</select></label><label>播放速度<select id="rate">${rates.map(n=>'<option value="'+n+'">'+n.toFixed(2)+'×</option>').join('')}</select></label></fieldset><fieldset><legend>播放来源</legend><div class="mode-switch"><button data-mode="audio" aria-pressed="true">内置 MP3</button><button data-mode="speech" aria-pressed="false">浏览器朗读</button></div><p class="hint">内置音频在本机用 Kokoro 生成。浏览器朗读依赖系统英语 voice，适合前台使用，不能承诺锁屏连续播放。</p><label>英语语音<select id="voice"></select></label></fieldset><fieldset><legend>循环</legend><label class="sr-only" for="loop">循环方式</label><select id="loop"><option value="all">主列表循环</option><option value="one">单章循环</option><option value="off">顺序播放一次</option><option value="sentence">单句循环</option></select></fieldset><details id="imports"><summary>我的 MP3</summary><p class="hint">只在本机使用，不上传。刷新后需要重新导入。自选文件不含分段时间，也不会因切换预设而自动插入停顿。点击原文精确跳转时使用内置音频，保留自选文件关联。单句循环使用与原文对应的内置句子音频。</p><div id="import-list"></div><button id="batch-import">按章节文件名批量导入</button><details><summary>系统音频控件</summary><div id="native-audio"></div></details></details><p id="preferences-status" role="status"></p></div></dialog>
 <input type="file" id="file-input" accept=".mp3,audio/mpeg" hidden><input type="file" id="batch-input" accept=".mp3,audio/mpeg" multiple hidden>`;
const el=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const dialog=el<HTMLDialogElement>('more-settings');
const player=new Player(()=>queueMicrotask(render));el('native-audio').append(player.audio);
const chapterButtons=new Map<string,HTMLButtonElement>(),rows=new Map<string,{file:HTMLElement;remove:HTMLButtonElement}>();
let renderedChapter='',voicesSignature='',previousStatus='',noticeTimer:ReturnType<typeof setTimeout>,dragging=false,importTarget=chapters[0].id;
let lastActiveSentence='',lyricViewKey='',motionFrame=0;
const follower=new LyricsFollower(el('transcript'),()=>({top:matchMedia('(max-width:760px), (max-height:500px) and (orientation:landscape)').matches?el('chapters').getBoundingClientRect().bottom+18:Math.max(50,document.querySelector('.app-header')!.getBoundingClientRect().bottom+12),bottom:document.querySelector('.player-dock')!.getBoundingClientRect().top-22}));
const feedback=new LyricFeedback(el('transcript'));
el('more-settings').querySelector('.settings-content')!.append(el('source-info'),document.querySelector('footer')!);
const candidateTheme=new URLSearchParams(location.search).get('design');document.documentElement.dataset.theme=candidateTheme==='graphite'?'graphite':'indigo';
// A single persistent field does not restart or cross-fade on chapter changes.
function setAtmosphere(){
 const field=document.querySelector<HTMLElement>('.ambient-scene')!,colors=candidateTheme==='graphite'?['#4b6074','#725a71','#252b36']:['#3b6091','#895070','#23243c'];
 for(const [i,key]of ['--ambient-blue','--ambient-plum','--ambient-base'].entries())field.style.setProperty(key,colors[i]);
 prepareAmbient(field,colors);
}

for(const c of chapters){
 const button=document.createElement('button');button.dataset.chapter=c.id;button.textContent=c.title;button.addEventListener('click',()=>{follower.reset();player.select(c.id);});el('chapters').append(button);chapterButtons.set(c.id,button);
 const row=document.createElement('div');row.className='import-row';const label=document.createElement('div'),title=document.createElement('strong'),file=document.createElement('small');title.textContent=c.title;label.append(title,file);
 const choose=document.createElement('button');choose.textContent='导入';choose.setAttribute('aria-label','为'+c.title+'导入 MP3');choose.addEventListener('click',()=>{importTarget=c.id;el<HTMLInputElement>('file-input').click();});
 const remove=document.createElement('button');remove.textContent='移除';remove.setAttribute('aria-label','移除'+c.title+'本地音频');remove.addEventListener('click',()=>player.removeFile(c.id));
 row.append(label,choose,remove);el('import-list').append(row);rows.set(c.id,{file,remove});
}
function clock(seconds:number){if(!Number.isFinite(seconds))return '0:00';return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');}
function sourceText(p:HTMLElement,text:string){
 let at=0;for(const match of text.matchAll(/\[[^\]]+\]|×+|do sth\.?|\.{3,}|…+/g)){p.append(document.createTextNode(text.slice(at,match.index)));const slot=document.createElement('span');slot.className='slot';slot.textContent=match[0];slot.setAttribute('aria-label','模板留白：'+match[0]);p.append(slot);at=match.index!+match[0].length;}p.append(document.createTextNode(text.slice(at)));
}
const lyricVisibility=new IntersectionObserver(entries=>{for(const entry of entries)entry.target.classList.toggle('lyric-visible',entry.isIntersecting);},{rootMargin:'140px 0px'});
function mountChapter(){
 feedback.clear();lyricViewKey='';
 lyricVisibility.disconnect();
 const c=player.current;
  renderedChapter=c.id;el('transcript').dataset.lyricChapter=c.id;lastActiveSentence='';setAtmosphere();el('chapter-title').textContent=c.title;const content=document.createDocumentFragment(),sources=document.createDocumentFragment();let group='';
  c.segments.forEach(s=>{if((['connectors','phrases','examples'].includes(c.id))&&group!==s.category){group=s.category;const h=document.createElement('h2');h.textContent=group;h.className='lyric-heading';content.append(h);lyricVisibility.observe(h);}const article=document.createElement('div');article.className='passage';article.dataset.segment=s.id;const p=document.createElement('p');let textAt=0;s.sentences.forEach(u=>{const start=s.displayText.indexOf(u.displayText,textAt);p.append(document.createTextNode(s.displayText.slice(textAt,start)));textAt=start+u.displayText.length;const span=document.createElement('span');span.className='sentence';span.dataset.sentence=u.id;span.tabIndex=0;span.setAttribute('role','button');span.title='选中此句';const body=document.createElement('span');body.className='lyric-body';sourceText(body,u.displayText);span.append(body);const choose=()=>{if(!follower.canChoose())return;feedback.activate(span);follower.select(u.id);player.selectSentence(u.id);};span.addEventListener('click',choose);span.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();feedback.activate(span);follower.select(u.id);player.selectSentence(u.id);}});p.append(span);lyricVisibility.observe(span);});p.append(document.createTextNode(s.displayText.slice(textAt)));article.append(p);content.append(article);const info=document.createElement('p');info.textContent=(s.kind==='source-template'?'原文模板':s.kind==='source-example'?'原文例句':'原文短语')+' · '+s.category+(s.tier?' · '+s.tier:'');sources.append(info);});
  el('transcript').replaceChildren(content);el('source-lines').replaceChildren(sources);window.scrollTo({top:0,behavior:'instant'});follower.reset();
 }
function render(){
 const c=player.current;
 if(renderedChapter!==c.id)mountChapter();
 const active=player.activeSegment,activeId=player.activeSentenceId;
 const viewKey=[c.id,activeId,player.settings.selectedSentences[c.id],player.playing,player.busy,dragging].join('|');
 if(renderedChapter===c.id&&viewKey!==lyricViewKey){
  const units=player.sentences,activeIndex=units.findIndex(u=>u.id===activeId);
  document.querySelectorAll<HTMLElement>('.sentence').forEach((row,i)=>{const selected=row.dataset.sentence===player.settings.selectedSentences[c.id],current=row.dataset.sentence===activeId;row.classList.toggle('selected',selected);row.classList.toggle('current-sentence',current);row.classList.toggle('past-sentence',i<activeIndex);row.classList.toggle('next-sentence',i===activeIndex+1);const distance=i<activeIndex?'past':i===activeIndex+1?'next':i<=activeIndex+3?'near':'far';if(row.dataset.distance!==distance)row.dataset.distance=distance;const depth=lyricDepth(i-activeIndex);row.style.setProperty('--lyric-blur',depth.blur.toFixed(3)+'px');row.style.setProperty('--lyric-opacity',depth.opacity.toFixed(3));if(row.getAttribute('aria-pressed')!==String(selected))row.setAttribute('aria-pressed',String(selected));if(current){if(row.getAttribute('aria-current')!=='true')row.setAttribute('aria-current','true');}else if(row.hasAttribute('aria-current'))row.removeAttribute('aria-current');});
  el('transcript').classList.toggle('playing',(player.playing||player.busy)&&!!activeId);el('transcript').classList.toggle('focused',!!activeId);
  el('transcript').querySelectorAll<HTMLElement>('.passage').forEach((p,i)=>{p.classList.toggle('speaking',i===active&&player.playing);if(i===active&&player.playing)p.setAttribute('aria-current','true');else p.removeAttribute('aria-current');});
  follower.update(activeId,player.playing&&!dragging);lastActiveSentence=activeId??'';lyricViewKey=viewKey;
 }
 document.documentElement.dataset.visible=String(!document.hidden);
 const visiblePlaying=String(player.playing&&!document.hidden);if(document.documentElement.dataset.playing!==visiblePlaying)document.documentElement.dataset.playing=visiblePlaying;
 if(player.playing&&!document.hidden&&!motionFrame)motionFrame=requestAnimationFrame(tickProgress);
 if(!player.playing||document.hidden){if(motionFrame)cancelAnimationFrame(motionFrame);motionFrame=0;lastFrame=0;intervals.length=0;}
 for(const c of chapters){chapterButtons.get(c.id)!.setAttribute('aria-current',String(c.id===player.current.id));const row=rows.get(c.id)!,file=player.imported.get(c.id);row.file.textContent=file?.name??'使用内置音频';row.remove.hidden=!file;}
 const play=el<HTMLButtonElement>('play');const icon=player.playing||player.busy?'pause':'play';if(play.dataset.icon!==icon){play.dataset.icon=icon;play.innerHTML=icons[icon];}play.setAttribute('aria-label',player.playing||player.busy?'暂停':'播放');play.setAttribute('aria-busy',String(player.busy));
 paintProgress();
 el<HTMLSelectElement>('rate').value=String(player.settings.rate);el<HTMLSelectElement>('preset').value=player.settings.preset;el<HTMLSelectElement>('loop').value=player.settings.loop;const loopButton=el('loop-button');if(loopButton.dataset.mode!==player.settings.loop){const previous=loopButton.dataset.mode;loopButton.dataset.mode=player.settings.loop;loopButton.innerHTML=loopIcon(player.settings.loop);if(previous&&!follower.reduced.matches)loopButton.querySelector('svg')!.animate([{opacity:.6,transform:'scale(.92)'},{opacity:1,transform:'scale(1)'}],{duration:180,easing:'ease-out'});}loopButton.setAttribute('aria-label','循环方式：'+loopNames[player.settings.loop]);loopButton.title=loopNames[player.settings.loop]+'；长按直接选择';
 document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===player.settings.mode)));
 const signature=JSON.stringify(player.voices.map(v=>[v.voiceURI,v.name]));const voice=el<HTMLSelectElement>('voice');if(signature!==voicesSignature){voicesSignature=signature;voice.replaceChildren();const auto=document.createElement('option');auto.value='';auto.textContent=player.voices.length?'自动选择英语语音':'未找到英语语音';voice.append(auto);for(const v of player.voices){const option=document.createElement('option');option.value=v.voiceURI;option.textContent=v.name+' · '+v.lang;voice.append(option);}}voice.value=player.settings.voice;voice.disabled=player.settings.mode==='audio'||!player.voices.length;
 if(previousStatus!==player.status){previousStatus=player.status;clearTimeout(noticeTimer);const show=/失败|无法|不可用|离线|阻止|未找到|中断|不支持|关联|移除|请选择|非空/.test(player.status);el('status').textContent=show?player.status:'';el('status').hidden=!show;el('preferences-status').textContent=show?player.status:'';if(show)noticeTimer=setTimeout(()=>{el('status').hidden=true;el('preferences-status').textContent='';},7000);}
}
el('more-open').addEventListener('click',()=>dialog.showModal());el('more-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
el('play').addEventListener('click',()=>{if(player.playing||player.busy)player.pause();else void player.play();});el('previous').addEventListener('click',()=>{follower.reset();player.step(-1);});el('next').addEventListener('click',()=>{follower.reset();player.step(1);});
el('rate').addEventListener('change',e=>player.setRate(Number((e.target as HTMLSelectElement).value)));el('preset').addEventListener('change',e=>player.setPreset((e.target as HTMLSelectElement).value as Preset));el('loop').addEventListener('change',e=>player.setLoop((e.target as HTMLSelectElement).value as LoopMode));el('voice').addEventListener('change',e=>player.setVoice((e.target as HTMLSelectElement).value));
let loopHold:ReturnType<typeof setTimeout>|undefined,loopHeld=false,loopToast:ReturnType<typeof setTimeout>|undefined;
const showLoop=()=>{const toast=el('loop-toast');toast.textContent=loopNames[player.settings.loop];toast.hidden=false;clearTimeout(loopToast);loopToast=setTimeout(()=>{toast.hidden=true;},1100);};
const chooseLoop=()=>{loopHeld=true;dialog.showModal();el('loop').focus();};
el('loop-button').addEventListener('pointerdown',()=>{loopHeld=false;loopHold=setTimeout(chooseLoop,500);});
for(const name of ['pointerup','pointercancel','pointerleave'])el('loop-button').addEventListener(name,()=>clearTimeout(loopHold));
el('loop-button').addEventListener('contextmenu',e=>{e.preventDefault();clearTimeout(loopHold);if(!dialog.open)chooseLoop();});
el('loop-button').addEventListener('click',()=>{if(loopHeld){loopHeld=false;return;}const modes:LoopMode[]=['all','one','off','sentence'];player.setLoop(modes[(modes.indexOf(player.settings.loop)+1)%modes.length]);showLoop();});document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.addEventListener('click',()=>player.setMode(b.dataset.mode as Mode)));
const progress=el<HTMLInputElement>('progress');let lastSeekAt=0,lastSeekValue='',ignoreRangeEventsUntil=0;
function paintProgress(){
 const ratio=dragging?Number(progress.value)/1000:player.progress,position=dragging?ratio*player.duration:player.position;
 if(!dragging){const value=String(Math.round(ratio*1000));if(progress.value!==value)progress.value=value;}
 progress.parentElement!.style.setProperty('--progress-scale',String(ratio));progress.disabled=player.settings.mode==='audio'&&!player.duration;
 const audioMode=player.settings.mode==='audio',elapsed=audioMode?clock(position):Math.round(ratio*100)+'%',remaining=audioMode?'−'+clock(Math.ceil(Math.max(0,player.duration-position))):'',total=audioMode?clock(player.duration):'朗读进度';
 const valueText=audioMode?elapsed+' / '+total:elapsed;if(progress.getAttribute('aria-valuetext')!==valueText)progress.setAttribute('aria-valuetext',valueText);
 for(const [id,text] of [['elapsed',elapsed],['remaining',remaining],['total',total]])if(el(id).textContent!==text)el(id).textContent=text;
}

let lastFrame=0;const intervals:number[]=[];
function tickProgress(now:number){if(lastFrame&&now-lastFrame<500){intervals.push(now-lastFrame);if(intervals.length>120)intervals.shift();if(shouldReduceEffects(intervals))document.documentElement.dataset.effects='quiet';}lastFrame=now;motionFrame=0;if(!player.playing||document.hidden)return;paintProgress();if((player.activeSentenceId??'')!==lastActiveSentence&&!dragging)render();if(!motionFrame)motionFrame=requestAnimationFrame(tickProgress);}
function commitSeek(){const value=progress.value;if(value===lastSeekValue&&performance.now()-lastSeekAt<100)return;lastSeekAt=performance.now();lastSeekValue=value;follower.resume();player.seek(Number(value)/1000);queueMicrotask(()=>follower.returnToCurrent());}
let pointerDrag:{id:number;left:number;width:number}|undefined;
function previewPointer(x:number){if(!pointerDrag)return;progress.value=String(scrubValue(x,pointerDrag.left,pointerDrag.width));paintProgress();}
function finishDrag(commit:boolean){if(!dragging)return;dragging=false;const pointer=pointerDrag;pointerDrag=undefined;if(pointer&&progress.hasPointerCapture(pointer.id))progress.releasePointerCapture(pointer.id);progress.parentElement!.dataset.seeking='false';if(commit)commitSeek();else paintProgress();ignoreRangeEventsUntil=performance.now()+160;render();}
progress.addEventListener('pointerdown',e=>{if(progress.disabled||e.button>0||pointerDrag)return;e.preventDefault();ignoreRangeEventsUntil=0;const box=progress.getBoundingClientRect();pointerDrag={id:e.pointerId,left:box.left,width:box.width};dragging=true;follower.hold();progress.parentElement!.dataset.seeking='true';progress.focus({preventScroll:true});try{progress.setPointerCapture(e.pointerId);}catch{/* Window listeners also cover synthetic events and older capture implementations. */}previewPointer(e.clientX);render();});
window.addEventListener('pointermove',e=>{if(pointerDrag?.id===e.pointerId){e.preventDefault();previewPointer(e.clientX);}},{passive:false});
progress.addEventListener('lostpointercapture',e=>{if(pointerDrag?.id===e.pointerId)finishDrag(false);});
window.addEventListener('blur',()=>finishDrag(false));
progress.addEventListener('input',()=>{if(performance.now()<ignoreRangeEventsUntil){paintProgress();return;}if(dragging)paintProgress();else commitSeek();});
progress.addEventListener('change',()=>{if(performance.now()<ignoreRangeEventsUntil){paintProgress();return;}if(dragging)finishDrag(true);else commitSeek();});
progress.addEventListener('keydown',()=>{ignoreRangeEventsUntil=0;});
window.addEventListener('pointerup',e=>{if(pointerDrag?.id===e.pointerId)finishDrag(true);});window.addEventListener('pointercancel',e=>{if(pointerDrag?.id===e.pointerId)finishDrag(false);});
document.addEventListener('visibilitychange',()=>{if(document.hidden){finishDrag(false);if(motionFrame)cancelAnimationFrame(motionFrame);motionFrame=0;}render();if(!document.hidden)queueMicrotask(()=>follower.reveal());});
el<HTMLInputElement>('file-input').addEventListener('change',e=>{const input=e.target as HTMLInputElement,file=input.files?.[0];if(file)try{player.importFile(importTarget,file);}catch(error){player.status=String(error);render();}input.value='';});el('batch-import').addEventListener('click',()=>el<HTMLInputElement>('batch-input').click());el<HTMLInputElement>('batch-input').addEventListener('change',e=>{const input=e.target as HTMLInputElement;let count=0;for(const file of input.files??[]){const id=file.name.replace(/\.mp3$/i,'').replace(/-(slow|recite)$/,'');if(chapters.some(c=>c.id===id))try{player.importFile(id,file);count++;}catch{}}player.status='已关联 '+count+' 个本机文件，刷新后需重新导入。';input.value='';render();});
new ResizeObserver(entries=>{document.documentElement.style.setProperty('--dock-height',entries[0].target.getBoundingClientRect().height+'px');}).observe(document.querySelector('.player-dock')!);
window.addEventListener('pageshow',()=>follower.reveal());
render();setupPwa(()=>player.playing||player.busy);
