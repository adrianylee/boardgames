import http from 'node:http';
import {readFile, writeFile} from 'node:fs/promises';
import {dirname, resolve, extname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = dirname(fileURLToPath(import.meta.url));
const out = resolve(root, '../../public/art/long-shot');
const presets = JSON.parse(await readFile(resolve(root,'presets.json'),'utf8'));
const allowed = new Set(presets.map(p=>p.file));
http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://127.0.0.1:8963');
  if(req.method==='POST'&&url.pathname.startsWith('/capture/')){
   if(req.headers.origin&&req.headers.origin!=='http://127.0.0.1:8963')throw Error('Unexpected origin');
   const file=url.pathname.slice('/capture/'.length);if(!allowed.has(file))throw Error('Unknown capture');
   const parts=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8e6)throw Error('Capture too large');parts.push(chunk);}
   const bytes=Buffer.concat(parts);if(!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('PNG required');
   await writeFile(resolve(out,file),bytes);res.writeHead(200);res.end('Saved');return;
  }
  const file=resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));if(!file.startsWith(root+sep))throw Error('Invalid path');
  const data=await readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.json':'application/json'})[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
 }catch(e){res.writeHead(400);res.end(e.message);}
}).listen(8963,'127.0.0.1',()=>console.log('Long Shot capture tool http://127.0.0.1:8963'));
