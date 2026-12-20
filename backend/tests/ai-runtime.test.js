import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {aiRuntime,ollamaEndpoint,localAIText,validateAIResult} from '../src/services/ai-runtime.js';
const schema={type:'object',properties:{answer:{type:'string'}},required:['answer'],additionalProperties:false};

test('local AI endpoint rejects remote addresses, credentials and paths',()=>{
 for(const url of ['https://example.com','http://169.254.169.254','http://user:pass@localhost','http://127.0.0.1/secret','file:///tmp/model']){
  process.env.OLLAMA_BASE_URL=url;assert.throws(ollamaEndpoint);
 }
 process.env.OLLAMA_BASE_URL='http://127.0.0.1:11434';assert.equal(ollamaEndpoint(),'http://127.0.0.1:11434/api/chat');
});

test('AI rejects invented fields and malformed structured output',()=>{
 assert.throws(()=>validateAIResult({answer:'ok',admin:true},schema));
 assert.throws(()=>validateAIResult({answer:3},schema));
 assert.throws(()=>validateAIResult({},schema));
 assert.deepEqual(validateAIResult({answer:'ok'},schema),{answer:'ok'});
});

test('local model request uses schema, bounded generation and no browser session token',async()=>{
 const server=http.createServer(async(req,res)=>{
  assert.equal(req.url,'/api/chat');assert.equal(req.headers.authorization,undefined);
  let body='';for await(const part of req)body+=part;const data=JSON.parse(body);
  assert.equal(data.model,'local-fixture');assert.equal(data.stream,false);assert.equal(data.options.num_predict,1800);assert.deepEqual(data.format,schema);
  res.setHeader('Content-Type','application/json');res.end(JSON.stringify({message:{content:JSON.stringify({answer:'Fixture response; no account action performed.'})}}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  process.env.AI_PROVIDER='ollama';process.env.OLLAMA_MODEL='local-fixture';process.env.OLLAMA_BASE_URL='http://127.0.0.1:'+server.address().port;
  delete process.env.AI_USER_PRICING;assert.equal(aiRuntime().free,true);assert.equal(aiRuntime().text,true);
  assert.equal((await localAIText('assistant',{request:'Help'},schema,'Use provided facts only')).answer,'Fixture response; no account action performed.');
 }finally{await new Promise(resolve=>server.close(resolve));delete process.env.OLLAMA_MODEL;delete process.env.OLLAMA_BASE_URL;delete process.env.AI_PROVIDER;}
});
