import {ApiError} from '../utils/apiError.js';

export function aiRuntime() {
 const provider=process.env.AI_PROVIDER||'openai';
 return {provider,text:provider==='ollama'?!!process.env.OLLAMA_MODEL:provider==='openai'&&!!process.env.OPENAI_API_KEY,image:!!process.env.OPENAI_API_KEY,free:process.env.AI_USER_PRICING!=='paid'};
}

// The model endpoint is operator configured and local only, never supplied by a user.
export function ollamaEndpoint() {
 let url;
 try {url=new URL(process.env.OLLAMA_BASE_URL||'http://127.0.0.1:11434');}catch{throw new ApiError('Invalid local AI endpoint configuration',503);}
 if(!['http:','https:'].includes(url.protocol)||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw new ApiError('Ollama must use a local loopback endpoint without credentials or a path',503);
 return new URL('/api/chat',url).href;
}

export function validateAIResult(value,schema,depth=0) {
 if(depth>12)throw new ApiError('AI response is too deeply nested',502);
 const fail=()=>{throw new ApiError('AI returned an invalid structured response',502);};
 if(schema.type==='object'){
  if(!value||typeof value!=='object'||Array.isArray(value))fail();
  for(const k of schema.required||[])if(!Object.hasOwn(value,k))fail();
  for(const [k,v]of Object.entries(value)){if(!Object.hasOwn(schema.properties,k))fail();validateAIResult(v,schema.properties[k],depth+1);}
 }else if(schema.type==='array'){
  if(!Array.isArray(value)||value.length>100)fail();
  value.forEach(v=>validateAIResult(v,schema.items,depth+1));
 }else if(schema.type==='string'){
  if(typeof value!=='string'||value.length>20000||(schema.enum&&!schema.enum.includes(value)))fail();
 }else fail();
 return value;
}

export async function localAIText(task,input,schema,instructions) {
 if(!process.env.OLLAMA_MODEL)throw new ApiError('Install a local model and configure OLLAMA_MODEL',503);
 let response;
 try{response=await fetch(ollamaEndpoint(),{method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),headers:{'Content-Type':'application/json'},body:JSON.stringify({model:process.env.OLLAMA_MODEL,stream:false,format:schema,messages:[{role:'system',content:instructions},{role:'user',content:JSON.stringify(input).slice(0,70000)}],options:{num_predict:1800,temperature:0.2}})});}catch{throw new ApiError('Local AI is unavailable. Start Ollama and load the configured model.',503);}
 if(!response.ok)throw new ApiError('Local AI rejected the request; check the configured model',502);
 const reader=response.body.getReader();let size=0;const chunks=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>200000){await reader.cancel();throw new ApiError('AI response exceeded the size limit',502);}chunks.push(value);}}finally{reader.releaseLock();}
 let result;
 try{const data=JSON.parse(Buffer.concat(chunks).toString());result=JSON.parse(data.message.content);}catch{throw new ApiError('Local AI returned invalid JSON',502);}
 return validateAIResult(result,schema);
}
