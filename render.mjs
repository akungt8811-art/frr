import { chromium } from 'playwright';
import { spawn, execFileSync } from 'node:child_process';
import { readdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
const FPS=30;
const html=existsSync('index.html')?'index.html':readdirSync('.').find(f=>f.endsWith('.html'));
if(!html) throw new Error('Tidak ada file HTML di root repository.');
const run=(cmd,args)=>execFileSync(cmd,args,{stdio:'inherit'});
const browser=await chromium.launch();
const page=await browser.newPage({viewport:{width:720,height:1280}});
await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
page.on('pageerror',e=>console.error('PAGE ERROR:',e.message));
await page.goto('file://'+path.resolve(html));
await page.waitForFunction(()=>typeof window.renderAt==='function',null,{timeout:60000});
// BE adalah binding global di HTML, bukan window.BE.
const scenes=await page.evaluate(()=>BE.map((b,i)=>({index:i,duration:Number(b[0])||0,speaker:String(b[7]||''),text:String(b[8]||'')})));
if(!scenes.length) throw new Error('Daftar adegan BE kosong.');
writeFileSync('scenes_voice.json',JSON.stringify(scenes,null,2));
console.log('Membuat voice-over dialog...');
run('python',['generate_voice.py','scenes_voice.json']);
const meta=JSON.parse(readFileSync('voice_metadata.json','utf8'));
const durations=scenes.map((s,i)=>Math.max(s.duration,(meta[String(i)]?.duration||0)+0.35));
await page.evaluate(ds=>{for(let i=0;i<BE.length;i++)BE[i][0]=ds[i];ST.length=0;let total=0;for(const b of BE){ST.push(total);total+=Number(b[0])||0;}TOT=total;window.TOT_=total;},durations);
const timeline=await page.evaluate(()=>({starts:[...ST],total:TOT}));
const clips=scenes.map((s,i)=>({file:meta[String(i)]?.file,start:timeline.starts[i]})).filter(x=>x.file&&existsSync(x.file));
if(!clips.length) throw new Error('Tidak ada voice-over yang berhasil dibuat.');
const a=['-y']; for(const c of clips)a.push('-i',c.file);
const filters=clips.map((c,i)=>`[${i}:a]aresample=44100,adelay=${Math.round(c.start*1000)}|${Math.round(c.start*1000)}[a${i}]`);
filters.push(clips.map((_,i)=>`[a${i}]`).join('')+`amix=inputs=${clips.length}:duration=longest:normalize=0,alimiter=limit=0.95[aout]`);
a.push('-filter_complex',filters.join(';'),'-map','[aout]','-t',String(timeline.total),'-ac','2','-ar','44100','-c:a','aac','-b:a','160k','voice_only.m4a'); run('ffmpeg',a);
const frames=Math.ceil(timeline.total*FPS);
const ff=spawn('ffmpeg',['-y','-f','image2pipe','-c:v','mjpeg','-framerate',String(FPS),'-i','-','-i','voice_only.m4a','-map','0:v:0','-map','1:a:0','-c:v','libx264','-pix_fmt','yuv420p','-preset','veryfast','-crf','18','-movflags','+faststart','-c:a','aac','-b:a','160k','-shortest','out.mp4'],{stdio:['pipe','inherit','inherit']});
ff.stdin.on('error',e=>console.error('FFmpeg stdin:',e.message)); const done=new Promise(r=>ff.on('close',r));
for(let i=0;i<=frames;i++){const data=await page.evaluate(s=>{window.renderAt(s);return document.getElementById('c').toDataURL('image/jpeg',0.95);},i/FPS);const buf=Buffer.from(data.split(',')[1],'base64');if(!ff.stdin.write(buf))await new Promise(r=>ff.stdin.once('drain',r));if(i%300===0)console.log(`Frame ${i}/${frames}`);}
ff.stdin.end(); const code=await done; await browser.close(); if(code!==0)throw new Error(`FFmpeg gagal: ${code}`); console.log('Selesai: out.mp4, dialog saja.');

