import { spawn } from 'node:child_process';
import { mkdirSync, openSync } from 'node:fs';
// Accept common preview-runner flags while keeping Wrangler as the development server.
const verify=process.argv.includes('--verify');
const args=process.argv.slice(2).filter(x=>!['--strictPort','--verify'].includes(x));
for(let i=0;i<args.length;i++)if(args[i]==='--host')args[i]='--ip';
const child=spawn(process.execPath,['node_modules/wrangler/bin/wrangler.js','dev',...(args.includes('--ip')?[]:['--ip','0.0.0.0']),...args],{stdio:'inherit'});
let verification;
if(verify){
  mkdirSync('.qa',{recursive:true});const log=openSync('.qa/integration.txt','w');
  const port=args.includes('--port')?args[args.indexOf('--port')+1]:'8787';
  verification=spawn(process.execPath,['test/integration.js'],{stdio:['ignore',log,log],env:{...process.env,TEST_URL:`http://127.0.0.1:${port}`}});
  verification.on('exit',code=>console.log(`Integration checks finished: ${code===0?'PASS':'FAIL'}. See .qa/integration.txt.`));
}
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{verification?.kill(signal);child.kill(signal);});
child.on('exit',code=>process.exit(code??0));
