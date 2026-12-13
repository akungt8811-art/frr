import asyncio,json,subprocess,sys
from pathlib import Path
import edge_tts
INPUT=sys.argv[1] if len(sys.argv)>1 else 'scenes_voice.json'
OUT=Path('voice_clips'); OUT.mkdir(exist_ok=True)
VOICES={'Dimas':('id-ID-ArdiNeural','+0%','+0Hz'),'Raka':('id-ID-ArdiNeural','+8%','+8Hz'),'Reza':('id-ID-ArdiNeural','-8%','-8Hz'),'Nisa':('id-ID-GadisNeural','+2%','+0Hz'),'Bu Guru':('id-ID-GadisNeural','-12%','-8Hz'),'Bu Kantin':('id-ID-GadisNeural','+8%','+5Hz'),'Narator':('id-ID-ArdiNeural','-5%','+0Hz')}
def duration(p):
 return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',str(p)],text=True).strip())
async def make(s):
 i=s['index']; text=(s.get('text') or '').strip(); who=(s.get('speaker') or '').strip()
 if not text or not who:return i,None,0.0
 voice,rate,pitch=VOICES.get(who,('id-ID-ArdiNeural','+0%','+0Hz')); p=OUT/f'scene_{i:03d}.mp3'
 await edge_tts.Communicate(text,voice,rate=rate,pitch=pitch).save(str(p)); return i,str(p),duration(p)
async def main():
 scenes=json.loads(Path(INPUT).read_text(encoding='utf-8')); sem=asyncio.Semaphore(2)
 async def safe(s):
  async with sem:
   for n in range(3):
    try:return await make(s)
    except Exception as e:
     if n==2: print(f"Scene {s['index']} gagal: {e}",file=sys.stderr); return s['index'],None,0.0
     await asyncio.sleep(2*(n+1))
 results=await asyncio.gather(*(safe(s) for s in scenes)); data={str(i):{'file':f,'duration':d} for i,f,d in results}
 Path('voice_metadata.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8'); count=sum(bool(x['file']) for x in data.values()); print(f'Voice-over berhasil: {count}/{len(scenes)}')
 if count==0: raise RuntimeError('Semua pembuatan voice-over gagal.')
asyncio.run(main())
