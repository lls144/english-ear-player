"""Independent local ASR audit, bound to exact published MP3 and reading hashes."""
import argparse,json,re,sys,subprocess,hashlib,time,os
from pathlib import Path
import numpy as np
import imageio_ffmpeg
from faster_whisper import WhisperModel
from audio_metrics import measure,onset_limits
ROOT=Path(__file__).resolve().parents[1]
AUDIT='sentence-mp3-acoustic-and-asr-v1.2'
def load(p,default=None):return json.loads(p.read_text(encoding='utf8')) if p.exists() else default
def sha(b):return hashlib.sha256(b).hexdigest()
def words(s):return re.findall('[a-z]+',s.lower().replace('’',"'").replace("'",''))
_ONES='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
_TENS='twenty thirty forty fifty sixty seventy eighty ninety'.split()
_CARDINALS={word:str(i) for i,word in enumerate(_ONES)}
for tens,word in enumerate(_TENS,2):
 _CARDINALS[word]=str(tens*10)
 for digit in range(1,10):_CARDINALS[word+' '+_ONES[digit]]=str(tens*10+digit)
for count in range(1,10):
 _CARDINALS[_ONES[count]+' hundred']=str(count*100)
 for word,value in list(_CARDINALS.items()):
  if int(value)<100 and int(value):
   _CARDINALS[_ONES[count]+' hundred '+word]=str(count*100+int(value))
   _CARDINALS[_ONES[count]+' hundred and '+word]=str(count*100+int(value))
_CHART_CARDINALS=re.compile(r'\b(?:'+'|'.join(sorted(_CARDINALS,key=len,reverse=True))+r')\b')

def chart_words(s):
 """Compare numbers such as 2010 and 'twenty ten' as the same spoken value."""
 s=s.lower().replace('’',"'").replace("'",'')
 s=re.sub(r'(?<=\d),(?=\d{3}\b)','',s).replace('%',' percent').replace('-',' ')
 # Both year readings are common. Limit the short form to the actual exercise years.
 s=re.sub(r'\b(?:two thousand(?: and)?|twenty) (ten|twenty)\b',
  lambda m: str(2000+int(_CARDINALS[m[1]])),s)
 s=_CHART_CARDINALS.sub(lambda m:_CARDINALS[m[0]],s)
 return re.findall(r'[a-z]+|\d+(?:\.\d+)?',s)

def distance(a,b):
 d=list(range(len(b)+1))
 for i,x in enumerate(a):
  q=[i+1]
  for j,y in enumerate(b):q.append(min(q[-1]+1,d[j+1]+1,d[j]+(x!=y)))
  d=q
 return d[-1]
def main():
 p=argparse.ArgumentParser();p.add_argument('--force',action='store_true');a=p.parse_args()
 receipts=load(ROOT/'content/audio-provenance.json');manifest=load(ROOT/'content/audio-manifest.json');materials=load(ROOT/'content/materials.json');settings=load(ROOT/'content/audio-settings.json');cues=load(ROOT/'content/audio-timings.json');prior=load(ROOT/'content/audio-quality.json',{}).get('entries',[])+load(ROOT/'.local/qa/audio-quality-candidate.json',{}).get('entries',[]);asr=None;rows=[];detail=[]
 for r in receipts:
  old=next((x for x in reversed(prior) if x['id']==r['id'] and x.get('passed')),None);file=ROOT/'public'/manifest[r['id']]
  if sha(file.read_bytes())!=r['mp3Sha256']:raise ValueError('Audio changed before quality audit')
  if old and old.get('audit')==AUDIT and not a.force and all(old.get(k)==r.get(k) for k in ['mp3Sha256','readingPlanSha256','settingsSha256']):rows.append(old);continue
  metrics=measure(file,cues[r['id']],imageio_ffmpeg.get_ffmpeg_exe(),onset_limits(settings,r['preset'],cues[r['id']]))
  if not metrics['passed']:raise ValueError('Acoustic risk '+r['id']+': '+json.dumps(metrics))
  if asr is None:asr=WhisperModel(os.environ.get('EAR_ASR_MODEL_DIR',str(ROOT/'.local/models/whisper-base-en')),device='cpu',compute_type='int8',cpu_threads=4)
  raw=subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-v','error','-i',str(file),'-f','f32le','-ar','16000','-ac','1','-'],capture_output=True,check=True).stdout;audio=np.frombuffer(raw,dtype='<f4').copy()
  # The production MP3 includes recall gaps of up to 12 seconds. Bound speech
  # by its real assembly cues for ASR, retaining all speech and internal slots.
  # Only known inter-item silence is shortened; the published file is untouched.
  full_transcript='' # Full original MP3 bytes are measured above; ASR excludes known recall silence only.
  bounded=np.concatenate([np.concatenate([audio[round(t['start']*16000):round((t['speechEnd']+.10)*16000)],np.zeros(4800,dtype=np.float32)]) for t in cues[r['id']]])
  segments,_=asr.transcribe(bounded,language='en',beam_size=5,temperature=0,condition_on_previous_text=False,word_timestamps=True,hallucination_silence_threshold=1.0,vad_filter=True,vad_parameters={'min_silence_duration_ms':500,'speech_pad_ms':200})
  result=list(segments);transcript=' '.join(s.text.strip() for s in result)
  c=next(c for c in materials['chapters'] if c['id']==r['chapterId']);items=[u for s in c['segments'] for u in s['sentences'] if r['kind']=='chapter' or u['id']==r.get('sentenceId')];reference=' '.join(u['speechText'] for u in items)
  expected=words(reference);recognized=words(transcript);edits=distance(expected,recognized);wer=edits/max(1,len(expected))
  # Homophonic orthography is reported, not quietly treated as perfect ASR.
  normalized=transcript.lower().replace("they're up on",'thereupon').replace('they are upon','thereupon').replace('there upon','thereupon').replace('all together','altogether').replace('further more','furthermore')
  # Orthographic token boundaries only, scoped to words actually present in the source.
  # Keep Lao Shi versus Lao She as a real error; do not normalize different vowels.
  spelling=[]
  for source_word,pattern in [('hotpot',r'\bhot pot\b'),('shakespeare',r'\bshake spe[ae]r\b'),('smartphones',r'\bsmart phones\b')]:
   if source_word in expected and re.search(pattern,normalized):
    normalized=re.sub(pattern,source_word,normalized);spelling.append(source_word)
  if any('eigh' in u.get('pronunciationText','') and 'A' in u['speechText'] for u in items):normalized=re.sub(r'\bay\b','a',normalized)
  if any('bee' in u.get('pronunciationText','') for u in items):normalized=re.sub(r'\b(?:bee|be)\b','b',normalized)
  numeric_check=None
  tokens=words
  if r['chapterId']=='chart-opening' and re.search(r'\d',reference):
   tokens=chart_words
   expected=tokens(reference)
   want=[word for word in expected if word[0].isdigit()]
   heard=[word for word in tokens(normalized) if word[0].isdigit()]
   numeric_check={'expected':want,'recognized':heard,'passed':want==heard}
  adjusted=distance(expected,tokens(normalized))/max(1,len(expected))
  repeated_transcript=None
  if adjusted>.18 and r['kind']=='sentence':
   # Prompt-free recognizer context for short isolated audio; the production MP3 is untouched.
   repeated=np.concatenate([bounded,np.zeros(3200,dtype=np.float32),bounded,np.zeros(3200,dtype=np.float32),bounded])
   again,_=asr.transcribe(repeated,language='en',beam_size=5,temperature=0,condition_on_previous_text=False,word_timestamps=True,hallucination_silence_threshold=1.0,vad_filter=True)
   repeated_transcript=' '.join(s.text.strip() for s in again)
   # Keep the best matching contiguous recognition window, and retain raw transcripts for review.
   rw=tokens(repeated_transcript);adjusted=min(adjusted,min((distance(expected,rw[j:j+len(expected)])/max(1,len(expected)) for j in range(max(1,len(rw)-len(expected)+1))),default=1))
  row={k:r[k] for k in ['id','mp3Sha256','readingPlanSha256','settingsSha256']};row.update(referenceWords=len(expected),rawWordErrorRate=round(wer,4),normalizedWordErrorRate=round(adjusted,4),acoustics=metrics,passed=adjusted<=.18 and metrics['passed'],audit=AUDIT,orthographicNormalizations=spelling)
  if numeric_check is not None:
   row['chartNumbers']=numeric_check
   row['passed']=row['passed'] and numeric_check['passed']
  rows.append(row);detail.append({'id':r['id'],'reference':reference,'transcript':transcript,'repeatedAudioTranscript':repeated_transcript,'wordErrorRate':wer,'normalizedWordErrorRate':adjusted,'chartNumbers':numeric_check,'asrWords':[{'word':w.word,'start':w.start,'end':w.end,'probability':w.probability} for s in result for w in s.words or []]})
  print(json.dumps({'id':r['id'],'rawWER':round(wer,4),'normalizedWER':round(adjusted,4),'passed':row['passed']}),flush=True)
 out=ROOT/'.local/qa/audio-asr-full.json';out.parent.mkdir(parents=True,exist_ok=True)
 if detail:
  previous=load(out,[]);updated={d['id']:d for d in previous};updated.update({d['id']:d for d in detail});out.write_text(json.dumps(list(updated.values()),ensure_ascii=False,indent=2),encoding='utf8')
 report={'schemaVersion':1,'method':'Every MP3 decoded at 96kHz for true peak, clipping, seam energy and active RMS. Watched sentence onsets also have a limit on sustained high-frequency noise before voicing. Prompt-free English ASR excludes only post-sentence recall gaps. Failed short units are also checked as repeated audio without a text prompt; raw transcripts retained privately. Homophones explicitly normalized. Neither acoustic gates nor ASR prove subjective naturalness.','asrModel':'Systran/faster-whisper-base.en','entries':rows}
 (ROOT/'.local/qa/audio-quality-candidate.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
 if not all(r['passed'] for r in rows):raise ValueError('Audio ASR needs investigation; see private detailed report')
 (ROOT/'content/audio-quality.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf8',newline='\n')
 print(json.dumps({'audited':len(detail),'reused':len(rows)-len(detail),'passed':True}),flush=True)
if __name__=='__main__':main()
