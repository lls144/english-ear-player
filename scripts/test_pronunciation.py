"""Local pinned G2P regression; public CI does not download or run the model."""
import json, subprocess, re
from kokoro_audio import ROOT,load,engine
from audio_quality import chart_words

model=engine(load(ROOT/'content/audio-settings.json'))
code="import {pronunciation} from './scripts/reading.mjs';console.log(JSON.stringify(['Between [A] and [B].','Ask sb. to do sth.','In [开始年], [A] rose from [开始年数值] to [结束年数值].'].map(t=>pronunciation(t))));"
rows=json.loads(subprocess.run(['node','--input-type=module','-e',code],cwd=ROOT,capture_output=True,check=True).stdout)
phonemes=[model.tokenizer.phonemize(r['pronunciationText'],lang='en-us') for r in rows]
# 'ay' and 'ey' actually yield /aɪ/ in this pinned eSpeak, despite their spelling.
assert 'eɪ' in phonemes[0] and 'aɪ' not in phonemes[0] and re.search('b[ˈˌ]?iː',phonemes[0]),phonemes[0]
assert rows[1]['speechText']=='Ask somebody to do something.'
assert re.search('s[ˈˌ]?ʌm',phonemes[1]),phonemes[1]
assert rows[2]['speechText']=='In 2010, A rose from 60 to 40.'
assert re.search('θ[ˈˌ]?aʊzənd',phonemes[2]) and 'sˈɪksti' in phonemes[2],phonemes[2]
assert chart_words('In twenty ten, A rose from sixty to forty.')==chart_words(rows[2]['speechText'])
assert chart_words('In 2020, A rose from 60 to 40.')!=chart_words(rows[2]['speechText'])
print(json.dumps({'passed':3,'displaySpeech':rows,'actualPhonemes':phonemes}))
