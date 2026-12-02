// Reviewed practice fills affect audio only. Display text always comes from the source.
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
export const speechPolicy='practice-fills-v1.4.5';
export function audioSettingsFor(settings,preset,unitIds){
 const {sentenceOverrides,...base}=settings,matched={};
 for(const id of unitIds){const rule={...sentenceOverrides?.[id]?.all,...sentenceOverrides?.[id]?.[preset]};if(Object.keys(rule).length)matched[id]=rule;}
 return {...base,presets:{[preset]:base.presets[preset]},...(Object.keys(matched).length?{sentenceOverrides:matched}:{})};
}
export function splitSentences(text){
 const dot='\uE000';
 const protectedText=text.replace(/\.{3,}|…+/g,s=>s.replace(/\./g,dot))
  .replace(/(?:^|\s|\/\/)[1-9]\.(?=[a-z])/gi,s=>s.replace('.',dot))
  .replace(/\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|vs|etc)\./gi,s=>s.replaceAll('.',dot))
  .replace(/\b(?:[A-Za-z]\.){2,}/g,s=>s.replaceAll('.',dot))
  .replace(/\b(?:sth|sb)\.(?=\s+[a-z])/g,s=>s.replace('.',dot));
 const result=[];let start=0;
 for(const m of protectedText.matchAll(/[.!?]+["”’']*(?:\s+["”’']+)*(?=\s|[A-Z]|$)/g)){const end=m.index+m[0].length;result.push(protectedText.slice(start,end).trim());start=end;}
 if(protectedText.slice(start).trim())result.push(protectedText.slice(start).trim());
 return result.filter(Boolean).map(s=>s.replaceAll(dot,'.'));
}
export function pronunciation(displayText){
 let text=displayText;const substitutions=[];
 const replace=(pattern,fn)=>{text=text.replace(pattern,(...args)=>{const original=args[0],replacement=typeof fn==='function'?fn(...args):fn;if(replacement===undefined)return original;substitutions.push({original,replacement});return replacement.replace(/\b([A-Z])\b/g,'\uE001$1\uE002');});};
 const slots={
  '开始年':'2010','对比年':'2020','开始年数值':'60','结束年数值':'40','差值':'20',
  '最大值的名词 B':'B','另一种变化的名词 A':'A','数据没怎么变动的 C':'C','对应数值':'30',
  '表头标题':'changes in library visits','主题词1':'visits to library A','主题词2':'visits to library B',
  '起始值':'120','结束值':'180','起始时间或群体':'2010','结束时间或群体':'2020',
  '种类总数':'five','对应百分数':'40 percent','数2':'25 percent','数3':'15 percent','数4':'10 percent','数5':'10 percent',
  '类别范围':'the three age groups','纵向对象1':'people under forty','纵向对象2':'people over fifty',
  '纵向对象':'people over fifty','横向指标':'satisfaction','数据':'40',
  '年份':'2018','特色内容':'public speaking','具体职责':'welcoming visitors',
  '具体任务1':'checking registrations','具体任务2':'answering questions','日期':'December 20','活动':'book fair',
  'n':'technological change','目的':'improve students’ communication skills','能力':'communication skills',
  '雇主':'our university','学校／项目':'the summer research program','城市':'Beijing',
  '身份':'a university student','doing sth':'asking for your advice','某种行为':'buy eco-friendly products',
  '某种观念':'environmental protection','核心价值':'long-term learning','片面追求':'exam scores',
  '具体帮助':'helping me prepare for the interview','核心论述对象/主人公，非谓语/介词短语':'the girl reading by the window'
 };
 // Practice fills for clauses and alternative branches stay tied to a source pattern.
 if(/^Were it not for/.test(text)&&text.includes('[句子]/disregard')){
  replace(/we would neglect the common phenomenon that\s*\+?\s*\[句子\]\/disregard/,'we would disregard');
 }
 replace(/^the phenomenon that \[句子\]$/i,'the phenomenon that fewer people are reading books');
 replace(/^the organization of$/i,'the organization of the book fair');
 if(/^Portrayed in the above drawing is/.test(text))replace(/\[完整句子\]/g,'two students are reading together in a library');
 if(/^An extraordinary drawing and a chart/.test(text))replace(/\[句子\]/g,'the drawing depicts a busy library, and the chart shows a rise in visitor numbers');
 if(/^Common as it is/.test(text))replace(/\[句子\]/g,'people should make time for daily reading.');
 if(/^All contestants must strictly adhere/.test(text))replace(/\[具体规定\]/g,'each speaker must finish within five minutes');
 if(/\[(?:完整句子|句子|具体规定)\]/.test(text)){
  const colon=text.search(/[:：]/);if(colon<0)throw Error('Whole-sentence placeholder needs a reviewed complete introduction');
  const original=text.slice(colon);text=text.slice(0,colon).trim().replace(/[.!?]$/,'')+'.';substitutions.push({original,replacement:'.'});
 }
 replace(/^To \[目的\] \(improve students' \[能力\] and enrich their extracurricular life\), \[雇主\] \(our university\)(?= is recruiting)/,'To improve students’ communication skills and enrich their extracurricular life, our university');
 replace(/the three\s*\[主题词\]/g,'the three categories');
 replace(/(?<=the idea of )\(environmental protection\)/g,'environmental protection');
 replace(/(?<=over )sth,\s*/g,'illegal dumping, ');
 replace(/(?<=an exhibition) \/ a series of exhibitions/g,'');
 replace(/(?<=regarding the upcoming \[活动\])\s*\/\s*the organization of$/i,'');
 if(/^Their improper conduct stems from self-interest, coupled with 1\./.test(text)){
  replace(/1\.(an obsession with[^/]+)(?:\/\/.*)?$/,(_,first)=>first);
 }
 replace(/(?<=the )amount\/number(?= of \[主题词2\])/g,'number');
 if(/^By contrast, there was a noticeable /.test(text)){
  replace(/\[开始年数值\]/g,'20');replace(/\[结束年数值\]/g,'40');
 }
 if(text.includes('[主题词2]')){
  replace(/\[起始值\]/g,'100');replace(/\[结束值\]/g,'70');
 }
 if(text.includes('[纵向对象1]')){
  replace(/\[横向指标\]/g,'uncertainty');replace(/\[数据\]/g,'50');
 }
 if(/^By contrast, the proportion of /.test(text)){
  replace(/\[横向指标\]/g,'dissatisfaction');replace(/\[纵向对象\]/g,'people aged forty-one to fifty');replace(/\[数据\]/g,'64');
 }
 replace(/^Coincident with the rapid development of A is the increasing popularity of B(?=[,/])/g,'Coincident with the rapid development of A is the increasing popularity of B');
 replace(/a \[身份\]/g,'a university student');
 replace(/\[([^\]]+)\]/g,(_,key)=>Object.hasOwn(slots,key.trim())?slots[key.trim()]:undefined);
 replace(/\[趋势\s*([AB])\]/g,(_,letter)=>letter==='A'?'rapid technological advances':'intensifying competition');
 replace(/\[(?:主题词|主题)\]|\[([A-D])\]/g,(_,letter)=>letter??'A');
 replace(/\bto do sth\./g,()=>{
  if(/^It is advisable/.test(text))return 'to review your notes regularly.';
  if(/^Therefore, unsurprisingly, people choose/.test(text))return 'to buy eco-friendly products.';
 });
 replace(/indicates\/reads\/says/g,'reads');
 replace(/a pair of\/a series of/g,'a pair of');
 replace(/The suggestions \/ reasons \/ details/g,'The suggestions');
 replace(/\(disciplined\/vibrant\/culturally inclusive(?:\/civilized\/well-functioning)?\)/g,'disciplined');
 replace(/social responsibility\/cultural identity/g,'social responsibility');
 replace(/^Folks are absorbed into a culture of ×+ which values ×+/, 'Folks are absorbed into a culture of A which values environmental protection');
 let letter=0;replace(/×+/g,()=>String.fromCharCode(65+letter++));
 replace(/\b(sth|sb)\./gi,(_,word)=>word.toLowerCase()==='sth'?'something':'somebody');
 if(/\b(?:sth|sb)\.$/i.test(displayText)&&!/[.!?]$/.test(text))text+='.';
 replace(/\bNot only\.{3,}but also\.{3,}/gi,'Not only does daily reading build vocabulary, but it also improves concentration.');
 replace(/^Meanwhile, the accompanying chart shows that \.{3,}$/i,'Meanwhile, the accompanying chart shows that library visits increased.');
 replace(/:\s*-\s*in the left drawing,\s*\.{3,}\s*,\s*whereas\/while in the right,\s*\.{3,}/i,
  ': in the left drawing, two students are reading together, whereas in the right drawing, a student is looking at a phone.');
 if(/caption|drawing reads/.test(text))replace(/\.{3,}|…+/g,'Read a little every day');
 const phraseFills=[
  [/^seemingly indifferent to /,'the discussion'],[/^the (?:growing )?importance of /,'regular exercise'],
  [/^the increasing pressure on /,'young workers'],[/^the growing demand for /,'digital skills'],
  [/^the increasing reliance on /,'smartphones'],[/^(?:the growing awareness|a growing awareness\/sense) of /,'public health'],
  [/^Altogether[,.]/,'regular exercise is worth the effort.']
 ];
 const phraseFill=phraseFills.find(([pattern])=>pattern.test(text));
 if(phraseFill)replace(/\s*\.{3,}|…+/g,' '+phraseFill[1]);
 replace(/\.{3,}|…+/g,'something');
 if(text.includes('//')){const original=text; text=text.split('//')[0].trimEnd().replace(/[.!?]$/,'')+'.';substitutions.push({original,replacement:text});}
 replace(/([A-Za-z]+)(?:\/[A-Za-z]+)+/g,match=>match.split('/')[0]);
 replace(/(\d+)%/g,(_,n)=>n+' percent');
 text=text.replace(/\s*\+\s*/g,' ').replace(/\s+([,:;])/g,'$1').replace(/\s+/g,' ').trim();
 if(/[\u3400-\u9fff\[\]×/]|\b(?:sth|sb)\.|\.{3}/.test(text))throw Error('Unreviewed speech placeholder: '+displayText);
 const names={A:'eigh',B:'bee',C:'see',D:'dee',E:'ee',F:'ef',G:'gee',H:'aitch',I:'eye',J:'jay',K:'kay',L:'el',M:'em',N:'en',O:'oh',P:'pee',Q:'cue',R:'ar',S:'ess',T:'tee',U:'you',V:'vee',W:'double you',X:'ex',Y:'why',Z:'zee'};
 const pronunciationText=text.replace(/\uE001([A-Z])\uE002/g,(_,letter)=>names[letter]);text=text.replace(/[\uE001\uE002]/g,'');
 return {speechText:text,pronunciationText,substitutions:substitutions.map(x=>({original:x.original.replace(/[\uE001\uE002]/g,''),replacement:x.replacement.replace(/[\uE001\uE002]/g,'')}))};
}

export function readingUnits(id,displayText,sourceIds=[]){
 const seen=new Map();return splitSentences(displayText).map(sentence=>{
  const key=hash(sentence).slice(0,12),n=seen.get(key)??0;seen.set(key,n+1);
  return {id:id+'-s-'+key+(n?'-'+n:''),displayText:sentence,...pronunciation(sentence),sourceIds};
 });
}
export function decorateSegment(s){
 const displayText=s.text,sentences=readingUnits(s.id,displayText,s.sourceIds);
 return {...s,displayText,speechText:sentences.map(u=>u.speechText).join(' '),speechPolicy,sentences,parts:sentences.map(u=>({text:u.speechText}))};
}
