/** Read-only signatures and response proofs against a dedicated loopback DFX network. */
import assert from 'node:assert/strict';
import {request as httpRequest} from 'node:http';
import {createHash} from 'node:crypto';
import {CanisterStatus,Certificate,Cbor,HttpAgent,lookup_path,lookupResultToBuffer,reconstruct,requestIdOf,hashValue} from '@icp-sdk/core/agent';
import {Principal} from '@icp-sdk/core/principal';

const sha=bytes=>createHash('sha256').update(bytes).digest();
const hex=bytes=>sha(bytes).toString('hex');
// The gateway also checks route precedence. Verify revealed leaf membership
// against the already authenticated root even when a merged wildcard witness
// cannot be searched by the SDK's ordered lookup.
function hasEmptyLeaf(tree, labels, index=0){
 if(tree[0]===1)return hasEmptyLeaf(tree[1],labels,index)||hasEmptyLeaf(tree[2],labels,index);
 if(tree[0]===3)return index===labels.length&&tree[1].length===0;
 if(tree[0]!==2||index===labels.length||!Buffer.from(tree[1]).equals(Buffer.from(labels[index])))return false;
 return hasEmptyLeaf(tree[2],labels,index+1);
}
export async function disposableProofs(host,id){
const server=new URL(host);
assert.equal(server.hostname,'127.0.0.1','Disposable verification only');
assert.equal(server.protocol,'http:');
assert.ok(server.port,'an explicit disposable gateway port is required');
const canisterId=Principal.fromText(id);
const agent=await HttpAgent.create({host,shouldFetchRootKey:true,shouldSyncTime:false,verifyQuerySignatures:true});
// The dfx disposable gateway omits the timestamp on its signed root-to-subnet
// delegation. Verify the SDK's signature/range proof and require freshness on
// each timestamped leaf explicitly. This adapter is fenced to loopback above.
const nowNs=()=>BigInt(Date.now())*1000000n;
function fresh(cert){
 const time=lookupResultToBuffer(cert.lookup_path(['time']));
 assert.ok(time?.length&&time.length<=10,'missing leaf timestamp');
 let value=0n;
 for(let i=0;i<time.length;i++){
  assert.equal(Boolean(time[i]&128),i+1<time.length,'malformed leaf timestamp');
  value|=BigInt(time[i]&127)<<BigInt(i*7);
 }
 const age=nowNs()-value;
 assert.ok(age>=-30000000000n&&age<=300000000000n,'stale disposable certificate');
}
const readState=agent.readState.bind(agent);
agent.readState=async(target,fields,...other)=>{
 const result=await readState(target,{...fields,disableTimeVerification:true},...other);
 fresh(result.verifiedCertificate);
 return result;
};
const status=await CanisterStatus.request({agent,canisterId,paths:['module_hash','subnet'],disableCertificateTimeVerification:true});
const subnetId=Principal.fromText(status.get('subnet').subnetId);
const statusProof=await agent.readState(canisterId,{paths:[[new TextEncoder().encode('subnet')]]});
const delegation=statusProof.verifiedCertificate.cert.delegation;
assert.deepEqual(Buffer.from(delegation.subnet_id),Buffer.from(subnetId.toUint8Array()));
const binding=await Certificate.create({certificate:delegation.certificate,rootKey:agent.rootKey,
 principal:{subnetId},disableTimeVerification:true});
const subnetKey=lookupResultToBuffer(binding.lookup_path(['subnet',subnetId.toUint8Array(),'public_key']));
assert.equal(subnetKey.length,133);
function request(path,encoding,method="GET"){
 const began=performance.now();
 return new Promise((resolve,reject)=>{
  const req=httpRequest(new URL(path,host),{method,headers:{Host:id+'.localhost:'+server.port,'Accept-Encoding':encoding}},res=>{
   const chunks=[];
   res.on('data',c=>chunks.push(c));
   res.on('error',reject);
   res.on('end',()=>resolve({status:res.statusCode,h:res.headers,body:Buffer.concat(chunks),elapsedMs:performance.now()-began}));
  });
  req.on('error',reject);
  req.setTimeout(30_000,()=>req.destroy(new Error(method+' '+path+' ('+encoding+') timed out')));
  req.end();
 });
}
async function checkProof({status,h,body}, method="GET", certifiedHeaders=[]){
 const certificate=h['ic-certificate'],expression=h['ic-certificateexpression'];
 assert.match(certificate,/version=2/);
 const full=certifiedHeaders.length>0;
 assert.match(expression,full?/request_certification:RequestCertification\{certified_request_headers:\[\],certified_query_parameters:\[\]\}/ : /no_request_certification: Empty\{\}/);
 if(full)assert.match(expression,/response_header_exclusions:ResponseHeaderList\{headers:\[\]\}/);
 const part=key=>{
  const found=certificate.match(new RegExp('(?:^|,\\s*)'+key+'=:([^:]+):'));
  assert.ok(found,key);
  return Buffer.from(found[1],'base64');
 };
 const encoded=part('certificate'),decoded=Cbor.decode(encoded);
 // The gateway supplies a pruned delegation. Bind its subnet to the earlier
 // read_state proof, which checked the canister's authorised subnet range.
 assert.deepEqual(Buffer.from(decoded.delegation.subnet_id),Buffer.from(subnetId.toUint8Array()));
 const leaf=Cbor.encode({tree:decoded.tree,signature:decoded.signature});
 const c=await Certificate.create({certificate:leaf,rootKey:subnetKey,principal:{subnetId}});
 fresh(c);
 const root=lookupResultToBuffer(c.lookup_path(['canister',canisterId.toUint8Array(),'certified_data']));
 assert.ok(root);
 const tree=Cbor.decode(part('tree'));
 assert.deepEqual(Buffer.from(await reconstruct(tree)),Buffer.from(root));
 const path=Cbor.decode(part('expr_path')).map(v=>typeof v==='string'?v:new TextDecoder().decode(v));
 const names=full?certifiedHeaders:JSON.parse(expression.match(/ResponseHeaderList\{headers: (\[[^\]]*\])/)[1]).map(n=>n.toLowerCase());
 const fields=Object.entries(h).filter(([k])=>names.includes(k)||k==='ic-certificateexpression')
  .flatMap(([key,value])=>(Array.isArray(value)?value:[value]).map(entry=>[key,entry]));
 fields.push([':ic-cert-status',status]);
 // The IC HTTP representation hash preserves repeated response headers,
 // including the stock asset host's separate Set-Cookie values.
 const pairs=fields.map(([name,value])=>Buffer.concat([sha(name),Buffer.from(hashValue(value))]));
 pairs.sort(Buffer.compare);
 const response=sha(Buffer.concat([sha(Buffer.concat(pairs)),sha(body)]));
 const requestBinding=full?sha(Buffer.concat([Buffer.from(requestIdOf({':ic-cert-method':method})),sha(new Uint8Array())])):'';
 const labels=[...path,sha(expression),requestBinding,response];
 const proof=lookupResultToBuffer(lookup_path(labels,tree));
 assert.ok(proof?.length===0||(path.at(-1)==='<*>'&&hasEmptyLeaf(tree,labels)),
  'response absent from the certified witness');
 return path;
}
return {module:status.get('module_hash'),nodes:status.get('subnet').nodeKeys?.size,agent,canisterId,request,checkProof};
}
export {hex};
