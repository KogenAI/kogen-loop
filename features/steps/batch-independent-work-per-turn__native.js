'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const build = 'github.com/KogenAI/kogen-build@v0.0.0-20261130213054-f1eed99b19bf';
const native = ['TestBatchEvidence','TestBatchInterrupted','TestAnInterruptedBuildResumesAndLandsOnceInTheSameConversation','TestNativeShellWriteToTheBaselineStopsTheRound'];
function run(cmd,args,cwd,timeout) {
  const r = spawnSync(cmd,args,{cwd,encoding:'utf8',timeout,maxBuffer:16000000,env:{...process.env,GOWORK:'off'}});
  if(r.error || r.status !== 0) throw Error(`${cmd} ${args.join(' ')}: ${r.error||r.status}\n${r.stdout}\n${r.stderr}`);
  return r.stdout;
}
function measure(mode) {
  const root=process.cwd(), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'loop-consumer-'));
  try {
    const m=JSON.parse(run('go',['mod','download','-json',build],root,25000));
    assert.equal(m.Sum,'h1:ctarbdcDiQmAitNDN76TAnVPXEH6Z2O58pRf5gBv3P0=');
    fs.cpSync(m.Dir,tmp,{recursive:true});
    for(const f of ['','build','go.mod','go.sum']) fs.chmodSync(path.join(tmp,f),f.includes('.')?0o600:0o700);
    fs.copyFileSync(path.join(__dirname,'batch-independent-work-per-turn__driver/native_test.go.txt'),path.join(tmp,'build/batch_evidence_test.go'));
    run('go',['mod','edit','-replace','github.com/KogenAI/kogen-loop='+root],tmp,10000);
    const flags=[];
    if(mode) {
      // Qualify the observer against known model-facing guidance. A wrong read result is
      // independent of prompt selection: it must fail even with grouping enabled.
      const replacements={};
      for(const [rel,from,to] of [['tools/defs.go','Run a command with','Gather independent reads in one response. Run a command with'],...(mode==='bad'?[['tools/conversation.go','return OutputItem(c.CallID(), result)','return OutputItem("mismatched", result)']]:[])]) {
        const src=path.join(root,rel),dst=path.join(tmp,path.basename(rel)+'.txt');
        const text=fs.readFileSync(src,'utf8');assert.ok(text.includes(from));fs.writeFileSync(dst,text.replace(from,to));replacements[src]=dst;
      }
      fs.writeFileSync(path.join(tmp,'overlay.json'),JSON.stringify({Replace:replacements}));flags.push('-overlay=overlay.json');
    }
    const names=mode?native.slice(0,1):native;
    const args=['test',...flags,'-count=1','-json','-timeout=55s','-run','^('+names.join('|')+')$','./build'];
    const text=run('go',args,tmp,90000);
    const rows=text.trim().split('\n').map(JSON.parse);
    for(const name of names) for(const action of ['run','pass']) assert.equal(rows.filter(r=>r.Test===name&&r.Action===action).length,1,`go ${args.join(' ')}: missing ${action} for ${name}`);
    return rows.flatMap(r=>{const m=(r.Output||'').match(/measurement independent=(\d+) requests=(\d+) calls=(\d+)/);return m?[m.slice(1).map(Number)]:[]});
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
}
if(require.main===module) {
  const mode=process.argv[2];
  try {const got=measure(mode==='baseline'?null:mode); if(mode==='baseline')console.log(JSON.stringify(got));else {assert.deepEqual(got,[[4,3,6],[7,3,9]]); console.log('grouped evidence accepted');}}
  catch(err){if(mode==='bad' && String(err).includes('evidence 0:') && String(err).includes('mismatched')) {console.log('misassociated evidence rejected');process.exitCode=1;}else throw err;}
} else {
  const {When,Then}=require('@cucumber/cucumber');
  When('batch-independent-work-per-turn: the native Build gathers both evidence sets and exercises its custody and resume fixtures',{timeout:119000},function(){try{this.rows=measure(null)}catch(e){this.issue=e}});
  Then('batch-independent-work-per-turn: the measured independent calls, model requests and total tool calls are',{timeout:1000},function(table){if(this.issue)throw this.issue;assert.deepEqual(this.rows,table.raw().slice(1).map(row=>row.map(Number)));});
}
