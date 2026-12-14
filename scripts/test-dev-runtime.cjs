/* global __dirname */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const configure = require('../app.config');

function withEnvironment(values, run) {
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  try { for (const [key,value] of Object.entries(values)) { if(value===undefined)delete process.env[key];else process.env[key]=value; } return run(); }
  finally { for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;} }
}

const runtime = 'a'.repeat(40);
test('local Metro reuses the installed runtime without changing other app configuration', () => {
  withEnvironment({DISKARTECH_LOCAL_RUNTIME_VERSION:runtime,EAS_BUILD:undefined,EAS_BUILD_PROFILE:undefined},()=>{
    const config={runtimeVersion:{policy:'fingerprint'},plugins:['expo-router'],scheme:'diskartech'};
    const result=configure({config});
    assert.equal(result.runtimeVersion,runtime);
    assert.equal(result.plugins,config.plugins);
    assert.equal(result.scheme,'diskartech');
    assert.deepEqual(config.runtimeVersion,{policy:'fingerprint'});
  });
});

test('builds and releases retain the original native fingerprint policy', () => {
  const config={runtimeVersion:{policy:'fingerprint'}};
  for(const profile of ['development','preview','production']) {
    withEnvironment({DISKARTECH_LOCAL_RUNTIME_VERSION:runtime,EAS_BUILD_PROFILE:profile,EAS_BUILD:'true'},()=>assert.equal(configure({config}),config));
  }
  withEnvironment({DISKARTECH_LOCAL_RUNTIME_VERSION:undefined,EAS_BUILD:undefined,EAS_BUILD_PROFILE:undefined},()=>assert.equal(configure({config}),config));
});

test('invalid local fingerprints are rejected', () => {
  withEnvironment({DISKARTECH_LOCAL_RUNTIME_VERSION:'invalid',EAS_BUILD:undefined,EAS_BUILD_PROFILE:undefined},()=>assert.throws(()=>configure({config:{}}),/Invalid local development runtime/));
});

function fixture() {
  const root=path.resolve(__dirname,'..');
  const files=new Map(['app.json','app.config.js','package-lock.json','eas.json'].map(file=>[path.join(root,file),file]));
  let calls=0, next=runtime, failed=false;
  const filename=path.join(__dirname,'start-dev.cjs');
  const instance=new Module(filename,module);
  instance.paths=module.paths;
  instance.require=name=>{
    if(name==='node:fs')return {
      readFileSync:file=>{if(!files.has(file))throw Error('not found');return files.get(file);},
      mkdirSync(){}, writeFileSync:(file,value)=>files.set(file,value),
    };
    if(name==='node:child_process')return {spawnSync:()=>{calls++;return failed?{status:1,stderr:'resolver failed'}:{status:0,stdout:JSON.stringify({runtimeVersion:next})};}};
    return require(name);
  };
  instance._compile(fs.readFileSync(filename,'utf8'),filename);
  return {read:()=>instance.exports.readRuntime(),get calls(){return calls;},
    changeNativeInputs(){files.set(path.join(root,'app.json'),'changed native config');},
    setRuntime(value){next=value;},fail(){failed=true;},
  };
}

test('runtime resolves once, reuses the cache, and recalculates after native inputs change', () => {
  const app=fixture();
  assert.equal(app.read(),runtime);
  assert.equal(app.read(),runtime);
  assert.equal(app.calls,1);
  app.changeNativeInputs();app.setRuntime('b'.repeat(40));
  assert.equal(app.read(),'b'.repeat(40));
  assert.equal(app.calls,2);
});

test('a failed runtime resolution cannot silently use a cache for different native inputs', () => {
  const app=fixture();app.read();app.changeNativeInputs();app.fail();
  assert.throws(()=>app.read(),/resolver failed/);
});
