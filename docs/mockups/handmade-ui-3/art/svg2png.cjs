const {chromium}=require('/opt/node-tools/node_modules/playwright');const fs=require('fs');const d=__dirname+'/bg/';
(async()=>{const b=await chromium.launch();const fs_=fs.readdirSync(d).filter(f=>f.endsWith('.svg')&&(!process.argv[2]||f.includes(process.argv[2])));
const run=async()=>{for(let f;f=fs_.shift();){const p=await b.newPage({viewport:{width:2880,height:2560}});await p.setContent('<style>body{margin:0;background:transparent}svg{display:block}</style>'+fs.readFileSync(d+f,'utf8'));await p.screenshot({path:d+f.replace('.svg','.png'),omitBackground:true});await p.close()}};
await Promise.all([run(),run(),run()]);await b.close()})();
