import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pronunciation,splitSentences,readingUnits,decorateSegment} from '../scripts/reading.mjs';
import {speechParts,sourceIndex} from '../scripts/source-only.mjs';
import {validate} from '../scripts/content.mjs';
import fs from 'node:fs';
test('a topic template is a single connected sentence with its original punctuation',()=>{
 const text='Behind the drawing/picture lies a profound message about [主题词], which merits further discussion.';
 const u=readingUnits('note',text,['original']);assert.equal(u.length,1);assert.equal(u[0].displayText,text);assert.equal(u[0].speechText,'Behind the drawing lies a profound message about A, which merits further discussion.');assert.deepEqual(speechParts(text),[{text:u[0].speechText}]);
});
test('trend slots read concrete terms and the topic letter A is not reduced to an article',()=>{
 const r=pronunciation('An era of [趋势 A] and [趋势 B] highlights [主题词].');assert.equal(r.speechText,'An era of rapid technological advances and intensifying competition highlights A.');assert.equal(r.pronunciationText,'An era of rapid technological advances and intensifying competition highlights eigh.');
});
test('numbered neutral slots do not turn into invented topics',()=>{
 const r=pronunciation('A culture of ×× values ××.');assert.equal(r.speechText,'A culture of A values B.');assert.equal(r.pronunciationText,'A culture of eigh values bee.');
});
test('sth and sb abbreviations expand without fragmenting the sentence',()=>{
 const sentences=splitSentences('Ask sb. to do sth. Then wait.');assert.deepEqual(sentences,['Ask sb. to do sth.','Then wait.']);assert.equal(pronunciation(sentences[0]).speechText,'Ask somebody to do something.');
});
test('commas clauses and semicolons do not create separate loop units',()=>{
 const s='The girl on the left, seemingly indifferent to the lecture, dismisses it; the other girl disagrees.';assert.deepEqual(splitSentences(s),[s]);
});
test('titles initialisms and decimals stay in their sentences',()=>{assert.deepEqual(splitSentences('Dr. Smith studies the U.S. economy at 3.14 percent. It changes.'),['Dr. Smith studies the U.S. economy at 3.14 percent.','It changes.']);});
test('whole-sentence placeholders retain display and stop at the complete introduction',()=>{const r=pronunciation('Portrayed here is a scene: [完整句子].');assert.equal(r.speechText,'Portrayed here is a scene.');assert.throws(()=>pronunciation('[完整句子]'),/complete introduction/);});
test('alternative clauses are selected rather than concatenated or expanded',()=>{assert.equal(pronunciation('×× brings benefits—improving competitive advantage/efficiency//bringing about fresh air.').speechText,'A brings benefits—improving competitive advantage.');});
test('a connector stays one unit and its practice fill stays out of the display',()=>{const u=readingUnits('connector','Not only...but also...');assert.equal(u.length,1);assert.equal(u[0].displayText,'Not only...but also...');assert.equal(u[0].speechText,'Not only does daily reading build vocabulary, but it also improves concentration.');});
test('unchanged sentence IDs survive insertion of another sentence',()=>{const a=readingUnits('parent','First sentence. Second sentence.');const b=readingUnits('parent','New sentence. First sentence. Second sentence.');assert.deepEqual(a.map(u=>u.id),b.slice(1).map(u=>u.id));});
test('unknown placeholders fail closed instead of receiving a made-up completion',()=>{assert.throws(()=>pronunciation('This concerns [unreviewed topic].'),/Unreviewed/);});
test('all current display texts remain the exact sourced text and speech is derivable',()=>{const m=JSON.parse(fs.readFileSync('content/materials.json'));validate(m);for(const c of m.chapters)for(const s of c.segments){assert.equal(s.displayText,s.text);assert.deepEqual(s,decorateSegment(s));assert.ok(s.parts.every(p=>!p.pauseMs));}const ledger=sourceIndex(m);assert.ok(ledger.entries.every(e=>e.displayTextSha256===e.textSha256&&e.sentencesSha256));});
test('editing just speech text cannot bypass source publication validation',()=>{const m=JSON.parse(fs.readFileSync('content/materials.json'));m.chapters[0].segments[0].speechText='Firstly, we should identify the problem.';assert.throws(()=>validate(m),/mapping/);});

test('spaced closing quotation marks stay with the caption sentence',()=>{const s='The caption reads: “A hotpot contains elements such as ‘Kung Fu,’ ‘Lao She,’ and ‘Shakespeare.’ ”';assert.deepEqual(splitSentences(s),[s]);});
test('reviewed source slots and alternatives keep the letter sentence grammatical',()=>{assert.equal(pronunciation('Regarding [主题], I, as a [身份], am writing this letter with the aim of [doing sth].').speechText,'Regarding A, I, as a university student, am writing this letter with the aim of asking for your advice.');assert.equal(pronunciation('The caption indicates/reads/says “...”').speechText,'The caption reads “Read a little every day”');});
test('chart readings use consistent years and values with category letters',()=>{
 const text='In [开始年], [最大值的名词 B] topped the three[主题词], while in [对比年], a remarkable decline/increase of [差值] occurred, from [开始年数值] to [结束年数值]. By contrast, there was a noticeable jump/decrease of [差值] from [开始年数值] to [结束年数值] during the same period in [另一种变化的名词 A ], and [数据没怎么变动的 C ] stayed at the same level of [对应数值].';
 const units=splitSentences(text).map(pronunciation);
 assert.deepEqual(units.map(u=>u.speechText),[
  'In 2010, B topped the three categories, while in 2020, a remarkable decline of 20 occurred, from 60 to 40.',
  'By contrast, there was a noticeable jump of 20 from 20 to 40 during the same period in A, and C stayed at the same level of 30.'
 ]);
 assert.match(units[0].pronunciationText,/In 2010, bee/);
});

test('volunteer practice fills sound concrete and stay separate from the display',()=>{
 const displayText="To [目的] (improve students' [能力] and enrich their extracurricular life), [雇主] (our university) is recruiting volunteers for [主题].";
 assert.equal(pronunciation(displayText).speechText,'To improve students’ communication skills and enrich their extracurricular life, our university is recruiting volunteers for A.');
 assert.equal(pronunciation('All contestants must strictly adhere to the following regulations: [具体规定].').speechText,'All contestants must strictly adhere to the following regulations: each speaker must finish within five minutes.');
 assert.equal(pronunciation('Selected volunteers will be responsible for [具体职责], including [具体任务1] and [具体任务2].').speechText,'Selected volunteers will be responsible for welcoming visitors, including checking registrations and answering questions.');
});

test('static-chart percentages add to 100 and table slots stay meaningful',()=>{
 const text='The percentage of [A] is the highest among all the [种类总数] categories, at approximately [对应百分数], whereas [B], [C], [D] and others account for [数2], [数3], [数4], and [数5] respectively.';
 const [unit]=readingUnits('pie',text);
 assert.equal(unit.displayText,text);
 const values=[...unit.speechText.matchAll(/(\d+) percent/g)].map(match=>Number(match[1]));
 assert.deepEqual(values,[40,25,15,10,10]);
 assert.equal(values.reduce((sum,value)=>sum+value),100);
 assert.match(pronunciation('Meanwhile, the proportions of [横向指标] in [纵向对象1] and [纵向对象2] are roughly equal, at around [数据]%.').speechText,/uncertainty in people under forty and people over fifty.*50 percent/);
});

test('both drawing details are spoken without leaving alternative syntax or pauses',()=>{
 const text='Portrayed in the above two drawings are a pair of/a series of thought-provoking scenes: - in the left drawing, ... , whereas/while in the right, ...';
 const [unit]=readingUnits('drawings',text);
 assert.equal(unit.displayText,text);
 assert.match(unit.speechText,/a pair of thought-provoking scenes: in the left drawing, two students are reading together, whereas in the right drawing, a student is looking at a phone\./);
});

test('numbered alternatives stay together and only the first complete branch is spoken',()=>{
 const displayText='Their improper conduct stems from self-interest, coupled with 1.an obsession with profits//2.a desire for convenience//3.a lack of awareness.';
 assert.deepEqual(splitSentences(displayText),[displayText]);
 assert.equal(pronunciation(displayText).speechText,'Their improper conduct stems from self-interest, coupled with an obsession with profits');
});
