import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
process.env.NODE_ENV='test';
process.env.AI_USER_PRICING='paid';
process.env.AI_PROVIDER='openai';
process.env.JWT_SECRET='isolated-test-access-secret-never-for-production';
process.env.JWT_REFRESH_SECRET='isolated-test-refresh-secret-never-for-production';
process.env.STRIPE_SECRET_KEY='sk_test_fixture_not_a_real_key';
process.env.STRIPE_WEBHOOK_SECRET='whsec_fixture_not_a_real_key';
process.env.STRIPE_PUBLISHABLE_KEY='pk_test_fixture_not_a_real_key';
process.env.MONGOMS_DOWNLOAD_DIR=process.env.MONGOMS_DOWNLOAD_DIR||new URL('../../../mongodb-binaries',import.meta.url).pathname.replace(/^\/(.:)/,'$1');
const repl=await MongoMemoryReplSet.create({replSet:{count:1}});
await mongoose.connect(repl.getUri());
const M=await import('../src/models/index.js');
const P=await import('../src/models/platform.js');
await Promise.all(Object.values(P.operationalModels).map(m=>m.createIndexes()));
await Promise.all(Object.values(M.entityModels).map(m=>m.createIndexes()));
await M.PaymentAttempt.createIndexes();await M.Operation.createIndexes();
const {signAccessToken}=await import('../src/utils/token.js');
const config=(await import('../src/config/index.js')).default;
const {getStripe}=await import('../src/services/payment.service.js');
const stripe=await getStripe();
const intents=new Map();let next=1,refunds=0;
stripe.paymentIntents.create=async(data)=>{const id='pi_fixture_'+next++;const intent={...data,id,client_secret:id+'_secret',status:'requires_payment_method',amount_received:0};intents.set(id,intent);return intent;};
stripe.paymentIntents.retrieve=async(id)=>{if(!intents.has(id))throw Error('Unknown test intent');return intents.get(id);};
stripe.refunds.create=async()=>{refunds++;return {id:'re_fixture',status:'succeeded'};};
const app=(await import('../src/app.js')).default;
const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
const base='http://127.0.0.1:'+server.address().port;
async function req(path,{user,method='GET',data,key,headers={}}={}){
 const res=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(user?{Authorization:'Bearer '+signAccessToken({id:String(user._id),version:(await M.User.findById(user._id)).auth_version||0})}:{}),...(key?{'Idempotency-Key':key}:{}),...headers},body:data===undefined?undefined:JSON.stringify(data)});
 return {status:res.status,data:await res.json()};
}
const createUser=async(name,extras={})=>{const u=await M.User.create({email:name+'@example.test',full_name:name,emailVerified:true,identity_status:'verified',...extras});await M.Wallet.create({user_id:String(u._id)});return u;};
const owner=await createUser('owner',{role:'admin',is_owner:true});
const admin=await createUser('admin',{role:'admin'});
const buyer=await createUser('buyer');const seller=await createUser('seller');const stranger=await createUser('stranger');
const id=u=>String(u._id);
let profile,gig,conv,invoice,order;
await M.PlatformSettings.create({key:'commission_rate',value:'0.20'});
await test('seller cannot self-approve or self-verify, and cannot publish before approval',async()=>{
 const p=await req('/api/entities/SellerProfile',{user:seller,method:'POST',data:{user_id:id(stranger),display_name:'Real seller',country:'Pakistan',status:'approved',is_verified:true,total_earnings:99999}});
 assert.equal(p.status,201);profile=p.data;assert.equal(profile.status,'pending');assert.equal(profile.user_id,id(seller));assert.equal(profile.is_verified,false);assert.equal(profile.total_earnings,0);
 assert.equal((await req('/api/auth/me',{user:seller,method:'PATCH',data:{is_seller:true}})).status,403);
 assert.equal((await req('/api/entities/Gig',{user:seller,method:'POST',data:{title:'Premature'}})).status,403);
 const approved=await req('/api/entities/SellerProfile/'+profile.id,{user:admin,method:'PATCH',data:{status:'approved'}});assert.equal(approved.status,200);
 const me=await req('/api/auth/me',{user:seller});assert.equal(me.data.is_seller,true);
 const g=await req('/api/entities/Gig',{user:seller,method:'POST',data:{title:'A real service',packages:{basic:{price:100,delivery_days:3}},status:'featured',rating_average:5}});
 assert.equal(g.status,201);assert.equal(g.data.status,'pending_review');assert.equal(g.data.rating_average,0);
 gig=(await req('/api/entities/Gig/'+g.data.id,{user:admin,method:'PATCH',data:{status:'published'}})).data;
});
await test('only owner delegates admin and owner cannot be suspended or stripped',async()=>{
 assert.equal((await req('/api/entities/User/'+id(stranger),{user:admin,method:'PATCH',data:{role:'admin'}})).status,403);
 assert.equal((await req('/api/entities/User/'+id(stranger),{user:owner,method:'PATCH',data:{role:'admin'}})).status,200);
 await M.User.updateOne({_id:stranger._id},{$set:{role:'buyer'}});
 assert.equal((await req('/api/entities/User/'+id(owner),{user:admin,method:'PATCH',data:{is_suspended:true}})).status,403);
 assert.equal((await req('/api/entities/User/'+id(owner),{user:owner,method:'PATCH',data:{role:'buyer'}})).status,403);
 assert.equal((await req('/api/entities/User/'+id(buyer),{user:buyer,method:'PATCH',data:{role:'admin'}})).status,403);
});
await test('chat participants read both directions, outsider cannot read or send',async()=>{
 conv=(await req('/api/messages/conversation/start',{user:buyer,method:'POST',data:{userId:id(seller)}})).data;assert.ok(conv.id);
 const first=await req('/api/entities/Message',{user:buyer,method:'POST',data:{conversation_id:conv.id,content:'Can we agree on $80?',sender_id:id(owner),receiver_id:id(owner)}});assert.equal(first.status,201);assert.equal(first.data.sender_id,id(buyer));assert.equal(first.data.receiver_id,id(seller));
 assert.equal((await req('/api/entities/Message',{user:seller,method:'POST',data:{conversation_id:conv.id,content:'Yes, I will invoice $80.'}})).status,201);
 const received=await req('/api/entities/Message/filter',{user:buyer,method:'POST',data:{criteria:{conversation_id:conv.id}}});assert.equal(received.data.length,2);
 assert.equal((await req('/api/entities/Conversation/'+conv.id,{user:stranger})).status,404);
 assert.equal((await req('/api/entities/Message/'+first.data.id,{user:stranger})).status,404);
 assert.equal((await req('/api/entities/Message',{user:stranger,method:'POST',data:{conversation_id:conv.id,content:'unrelated'}})).status,403);
 const all=await req('/api/entities/Conversation/list',{user:stranger});assert.equal(all.data.length,0);
});
await test('wallet checkout cannot bypass payment; insufficient funds rolls back all writes',async()=>{
 const before=await M.Order.countDocuments();
 assert.equal((await req('/api/orders/checkout',{user:buyer,method:'POST',key:'bad-external',data:{gigId:gig.id,packageType:'basic',paymentMethod:'stripe'}})).status,400);
 assert.equal((await req('/api/orders/checkout',{user:buyer,method:'POST',key:'insufficient',data:{gigId:gig.id,packageType:'basic',paymentMethod:'wallet'}})).status,400);
 assert.equal(await M.Order.countDocuments(),before);assert.equal(await M.Operation.countDocuments({key:'checkout:'+id(buyer)+':insufficient'}),0);
});
await test('invoice fixes accepted price, cannot be paid by another buyer, card confirms once',async()=>{
 const sent=await req('/api/messages/conversation/'+conv.id+'/invoices',{user:seller,method:'POST',data:{gigId:gig.id,title:'Agreed custom work',amount:80,deliveryDays:4}});assert.equal(sent.status,201);invoice=sent.data;assert.equal(invoice.total_amount,84);
 assert.equal((await req('/api/messages/invoices/'+invoice.id+'/accept',{user:stranger,method:'POST'})).status,409);
 assert.equal((await req('/api/messages/invoices/'+invoice.id+'/accept',{user:buyer,method:'POST'})).status,200);
 const created=await req('/api/payments/stripe/order-intent',{user:buyer,method:'POST',key:'invoice-intent',data:{invoiceId:invoice.id}});assert.equal(created.status,200);
 const intent=intents.get(created.data.paymentIntentId);
 const failure=await req('/api/payments/stripe/order-confirm',{user:buyer,method:'POST',data:{paymentIntentId:intent.id}});assert.equal(failure.status,409);assert.equal(await M.Order.countDocuments(),0);
 intent.status='succeeded';intent.amount_received=intent.amount;
 await M.Gig.updateOne({_id:gig.id},{$set:{'packages.basic.price':300}});
 assert.equal((await req('/api/payments/stripe/order-confirm',{user:stranger,method:'POST',data:{paymentIntentId:intent.id}})).status,404);
 const results=await Promise.all(Array.from({length:4},()=>req('/api/payments/stripe/order-confirm',{user:buyer,method:'POST',data:{paymentIntentId:intent.id}})));
 results.forEach(r=>assert.equal(r.status,201));assert.equal(new Set(results.map(r=>r.data.id)).size,1);order=results[0].data;assert.equal(order.price,80);assert.equal(order.total_amount,84);assert.equal(await M.Order.countDocuments(),1);assert.equal((await M.Wallet.findOne({user_id:id(seller)})).escrow_balance,64);
 const analysis=await req('/api/messages/conversation/'+conv.id+'/analysis',{user:admin});assert.equal(analysis.data.agreed[0].amount,80);assert.equal(analysis.data.settledPayments.length,1);
});
await test('deposit retries credit once and reject mismatched amount; invalid webhook fails',async()=>{
 const r=await req('/api/payments/stripe/deposit-intent',{user:buyer,method:'POST',key:'deposit-1',data:{amount:100}});assert.equal(r.status,200);const intent=intents.get(r.data.paymentIntentId);intent.status='succeeded';intent.amount_received=999;
 assert.equal((await req('/api/payments/stripe/deposit-confirm',{user:buyer,method:'POST',data:{paymentIntentId:intent.id}})).status,409);
 intent.amount_received=intent.amount;
 const results=await Promise.all(Array.from({length:4},()=>req('/api/payments/stripe/deposit-confirm',{user:buyer,method:'POST',data:{paymentIntentId:intent.id}})));results.forEach(r=>assert.equal(r.status,200));assert.equal((await M.Wallet.findOne({user_id:id(buyer)})).available_balance,100);
 assert.equal((await req('/api/payments/stripe/webhook',{method:'POST',data:{type:'payment_intent.succeeded'},headers:{'stripe-signature':'invalid'}})).status,400);
 const event={id:'evt_fixture',type:'payment_intent.succeeded',data:{object:intent}};const body=JSON.stringify(event);const sig=stripe.webhooks.generateTestHeaderString({payload:body,secret:config.stripe.webhookSecret});
 for(let n=0;n<2;n++){const res=await fetch(base+'/api/payments/stripe/webhook',{method:'POST',headers:{'Content-Type':'application/json','stripe-signature':sig},body});assert.equal(res.status,200);}
 assert.equal((await M.Wallet.findOne({user_id:id(buyer)})).available_balance,100);
});
await test('delivery releases escrow once; raw money edits and fake reviews are denied',async()=>{
 assert.equal((await req('/api/entities/Order/'+order.id,{user:seller,method:'PATCH',data:{status:'completed'}})).status,403);
 assert.equal((await req('/api/entities/Order/'+order.id,{user:buyer,method:'PATCH',data:{status:'in_progress'}})).status,200);
 assert.equal((await req('/api/entities/Order/'+order.id,{user:seller,method:'PATCH',data:{status:'delivered',deliverables:[{message:'Work ready'}]}})).status,200);
 const results=await Promise.all(Array.from({length:3},()=>req('/api/orders/'+order.id+'/complete',{user:buyer,method:'POST'})));results.forEach(r=>assert.equal(r.status,200));
 const wallet=await M.Wallet.findOne({user_id:id(seller)});assert.equal(wallet.available_balance,64);assert.equal(wallet.escrow_balance,0);
 assert.equal((await req('/api/entities/Wallet/'+String(wallet._id),{user:admin,method:'PATCH',data:{available_balance:99999}})).status,403);
 assert.equal((await req('/api/entities/Review',{user:stranger,method:'POST',data:{order_id:order.id,rating:5}})).status,403);
 const review=await req('/api/entities/Review',{user:buyer,method:'POST',data:{order_id:order.id,rating:4,comment:'Delivered the work'}});assert.equal(review.status,201);
 assert.equal((await M.Gig.findById(gig.id)).rating_average,4);
 assert.equal((await req('/api/entities/Review',{user:buyer,method:'POST',data:{order_id:order.id,rating:5}})).status,409);
});
await test('withdrawal reserves once, manual approval is not settlement, rejection refunds once',async()=>{
 const data={amount:20,method:'bank_transfer',account_details:'PK36SCBL0000001123456702'};
 const requested=await req('/api/withdrawals/request',{user:seller,method:'POST',key:'wd1',data});assert.equal(requested.status,201);const wd=requested.data;
 assert.equal((await req('/api/withdrawals/request',{user:seller,method:'POST',key:'wd1',data})).data.id,wd.id);
 assert.equal((await M.Wallet.findOne({user_id:id(seller)})).available_balance,44);
 assert.equal((await req('/api/withdrawals/'+wd.id+'/approve',{user:buyer,method:'PATCH'})).status,403);
 const approved=await req('/api/withdrawals/'+wd.id+'/approve',{user:admin,method:'PATCH'});assert.equal(approved.status,200);assert.equal(approved.data.status,'processing');assert.equal((await M.Wallet.findOne({user_id:id(seller)})).total_withdrawn,0);
 assert.equal((await req('/api/withdrawals/'+wd.id+'/reject',{user:admin,method:'PATCH',data:{reason:'No'}})).status,409);
 const settled=await req('/api/withdrawals/'+wd.id+'/reconcile',{user:admin,method:'POST',data:{reference:'TEST-ONLY-BANK-RECEIPT-1'}});assert.equal(settled.status,200);assert.equal(settled.data.status,'completed');assert.equal((await M.Wallet.findOne({user_id:id(seller)})).total_withdrawn,19.6);
 const second=await req('/api/withdrawals/request',{user:seller,method:'POST',key:'wd2',data});assert.equal(second.status,201);
 const rejected=await req('/api/withdrawals/'+second.data.id+'/reject',{user:admin,method:'PATCH',data:{reason:'Test rejection'}});assert.equal(rejected.status,200);
 assert.equal((await req('/api/withdrawals/'+second.data.id+'/reject',{user:admin,method:'PATCH',data:{reason:'Again'}})).status,409);assert.equal((await M.Wallet.findOne({user_id:id(seller)})).available_balance,44);
 assert.equal((await req('/api/withdrawals/request',{user:seller,method:'POST',key:'pkcard',data:{amount:10,method:'stripe',account_details:'acct_fake'}})).status,400);
});
await test('public seller data hides payout details and hostile filters/origins are rejected',async()=>{
 await M.SellerProfile.updateOne({_id:profile.id},{$set:{paypal_email:'private@example.test',stripe_connect_id:'acct_private'}});
 const pub=await req('/api/entities/SellerProfile/'+profile.id);assert.equal(pub.status,200);assert.equal(pub.data.paypal_email,undefined);assert.equal(pub.data.stripe_connect_id,undefined);
 assert.equal((await req('/api/entities/Gig/filter',{method:'POST',data:{criteria:{title:{$where:'anything'}}}})).status,400);
 assert.equal((await req('/api/entities/Message',{user:buyer,method:'POST',headers:{Origin:'https://untrusted.example'},data:{conversation_id:conv.id,content:'test'}})).status>=400,true);
});
await test('wallet checkout retry is idempotent and cancellation refunds exactly once',async()=>{
 await M.Gig.updateOne({_id:gig.id},{$set:{'packages.basic.price':10}});
 const data={gigId:gig.id,packageType:'basic',paymentMethod:'wallet'};
 const paid=await req('/api/orders/checkout',{user:buyer,method:'POST',key:'wallet-retry',data});assert.equal(paid.status,201);
 const replay=await req('/api/orders/checkout',{user:buyer,method:'POST',key:'wallet-retry',data});assert.equal(replay.data.id,paid.data.id);
 assert.equal((await M.Wallet.findOne({user_id:id(buyer)})).available_balance,89.5);
 const cancel=await req('/api/orders/'+paid.data.id+'/cancel',{user:buyer,method:'POST',data:{reason:'Test cancellation'}});assert.equal(cancel.status,200);
 const retry=await req('/api/orders/'+paid.data.id+'/cancel',{user:buyer,method:'POST',data:{reason:'Test cancellation'}});assert.equal(retry.status,200);
 assert.equal((await M.Wallet.findOne({user_id:id(buyer)})).available_balance,100);
 const raceUser=await createUser('race-buyer');await M.Wallet.updateOne({user_id:id(raceUser)},{$set:{available_balance:15}});
 const races=await Promise.all(['race-a','race-b'].map(key=>req('/api/orders/checkout',{user:raceUser,method:'POST',key,data})));
 assert.deepEqual(races.map(r=>r.status).sort(),[201,400]);assert.equal((await M.Wallet.findOne({user_id:id(raceUser)})).available_balance,4.5);
});
await test('Stripe refund failures roll back local state and successful refund is replay-safe',async()=>{
 const r=await req('/api/payments/stripe/order-intent',{user:buyer,method:'POST',key:'refund-order',data:{gigId:gig.id,packageType:'basic'}});assert.equal(r.status,200);
 const intent=intents.get(r.data.paymentIntentId);intent.status='succeeded';intent.amount_received=intent.amount;
 const paid=await req('/api/payments/stripe/order-confirm',{user:buyer,method:'POST',data:{paymentIntentId:intent.id}});assert.equal(paid.status,201);
 const original=stripe.refunds.create;stripe.refunds.create=async()=>{throw Error('simulated network failure');};
 assert.equal((await req('/api/orders/'+paid.data.id+'/refund',{user:admin,method:'POST',data:{reason:'test',destination:'original'}})).status,500);
 assert.equal((await M.Order.findById(paid.data.id)).status,'requirements_pending');
 stripe.refunds.create=original;
 assert.equal((await req('/api/orders/'+paid.data.id+'/refund',{user:admin,method:'POST',data:{reason:'test',destination:'original'}})).status,200);
 assert.equal((await req('/api/orders/'+paid.data.id+'/refund',{user:admin,method:'POST',data:{reason:'test',destination:'original'}})).status,200);assert.equal(refunds,1);
});
await test('PayPal captures are server-verified and retries create one order',async()=>{
 process.env.PAYPAL_CHECKOUT_ENABLED='true';process.env.PAYPAL_CLIENT_ID='fixture';process.env.PAYPAL_CLIENT_SECRET='fixture';
 const {paypalApi}=await import('../src/services/paypal-checkout.service.js');let providerOrder;let captures=0;
 paypalApi.request=async(path,method,data)=>{
  if(path==='/v2/checkout/orders'){providerOrder={id:'PAYPAL-FIXTURE-ORDER',status:'CREATED',purchase_units:data.purchase_units,links:[{rel:'payer-action',href:'https://www.sandbox.paypal.com/checkoutnow?token=fixture'}]};return providerOrder;}
  if(path.endsWith('/capture')){captures++;providerOrder.status='COMPLETED';providerOrder.purchase_units[0].payments={captures:[{id:'CAPTURE-FIXTURE',status:'COMPLETED',amount:providerOrder.purchase_units[0].amount}]};return providerOrder;}
  if(path==='/v1/notifications/verify-webhook-signature')return {verification_status:'FAILURE'};
  return providerOrder;
 };
 const r=await req('/api/payments/paypal/order',{user:buyer,method:'POST',key:'paypal-1',data:{gigId:gig.id,packageType:'basic'}});assert.equal(r.status,200);assert.ok(r.data.approvalUrl);
 assert.equal((await req('/api/payments/paypal/capture',{user:buyer,method:'POST',data:{paypalOrderId:r.data.paypalOrderId}})).status,409);
 providerOrder.status='APPROVED';
 assert.equal((await req('/api/payments/paypal/capture',{user:stranger,method:'POST',data:{paypalOrderId:r.data.paypalOrderId}})).status,404);
 const paid=await req('/api/payments/paypal/capture',{user:buyer,method:'POST',data:{paypalOrderId:r.data.paypalOrderId}});assert.equal(paid.status,201);
 const retry=await req('/api/payments/paypal/capture',{user:buyer,method:'POST',data:{paypalOrderId:r.data.paypalOrderId}});assert.equal(retry.status,201);assert.equal(retry.data.id,paid.data.id);assert.equal(captures,1);
 assert.equal((await M.Payment.findOne({order_id:paid.data.id})).provider_ref,'CAPTURE-FIXTURE');
 process.env.PAYPAL_WEBHOOK_ID='fixture';assert.equal((await req('/api/payments/paypal/webhook',{method:'POST',data:{event_type:'PAYMENT.CAPTURE.COMPLETED'}})).status,400);
});
await test('payout timeout holds funds for reconciliation without a second payout or refund',async()=>{
 await M.SellerProfile.updateOne({_id:profile.id},{$set:{country:'United States',stripe_connect_id:'acct_fixture'}});
 stripe.accounts.retrieve=async()=>({payouts_enabled:true,details_submitted:true,metadata:{platform_user_id:id(seller)}});let attempts=0;stripe.transfers.create=async()=>{attempts++;throw Error('timeout after possible transfer');};
 const withdrawal=await req('/api/withdrawals/request',{user:seller,method:'POST',key:'wd-timeout',data:{amount:20,method:'stripe',account_details:'acct_fixture'}});assert.equal(withdrawal.status,201);
 const before=(await M.Wallet.findOne({user_id:id(seller)})).available_balance;
 assert.equal((await req('/api/withdrawals/'+withdrawal.data.id+'/approve',{user:admin,method:'PATCH'})).status,502);
 assert.equal((await req('/api/withdrawals/'+withdrawal.data.id+'/approve',{user:admin,method:'PATCH'})).status,409);
 assert.equal((await req('/api/withdrawals/'+withdrawal.data.id+'/reject',{user:admin,method:'PATCH',data:{reason:'unsafe refund'}})).status,409);
 assert.equal((await M.Wallet.findOne({user_id:id(seller)})).available_balance,before);assert.equal(attempts,1);
});
await test('payout onboarding requires identity approval and verified provider ownership',async()=>{
 await M.SellerProfile.updateOne({_id:profile.id},{$set:{is_verified:false,country:'United States'}});
 assert.equal((await req('/api/withdrawals/connect/onboard',{user:seller,method:'POST'})).status,403);
 await M.SellerProfile.updateOne({_id:profile.id},{$set:{is_verified:true,country:'Pakistan'}});
 assert.equal((await req('/api/withdrawals/connect/onboard',{user:seller,method:'POST'})).status,400);
 await M.SellerProfile.updateOne({_id:profile.id},{$set:{country:'United States'}});
 stripe.accounts.retrieve=async()=>({metadata:{platform_user_id:id(stranger)}});
 assert.equal((await req('/api/withdrawals/connect/onboard',{user:seller,method:'POST'})).status,409);
 stripe.accounts.retrieve=async()=>({metadata:{platform_user_id:id(seller)}});
 stripe.accountLinks.create=async()=>({url:'https://connect.stripe.com/setup/test-fixture'});
 const ready=await req('/api/withdrawals/connect/onboard',{user:seller,method:'POST'});assert.equal(ready.status,200);assert.match(ready.data.url,/^https:\/\/connect\.stripe\.com/);
});

await test('delegated admins are restricted and only owner can change permissions',async()=>{
 const limited=await createUser('limited-admin');
 const grant=await req('/api/platform/admin/users/'+id(limited)+'/permissions',{user:owner,method:'PATCH',data:{capabilities:['users']}});assert.equal(grant.status,200);assert.equal(grant.data.role,'admin');
 assert.equal((await req('/api/entities/User/list',{user:limited})).status,200);
 assert.equal((await req('/api/entities/Wallet/list',{user:limited})).status,403);
 assert.equal((await req('/api/platform/admin/risks',{user:limited})).status,403);
 assert.equal((await req('/api/platform/admin/commission',{user:limited,method:'PUT',data:{percent:50}})).status,403);
 assert.equal((await req('/api/platform/admin/users/'+id(stranger)+'/permissions',{user:admin,method:'PATCH',data:{capabilities:['finance']}})).status,403);
 const stale=await fetch(base+'/api/platform/admin/summary',{headers:{Authorization:'Bearer '+signAccessToken({id:id(limited),version:0})}});assert.equal(stale.status,401);
 const overview=await req('/api/platform/admin/summary',{user:limited});assert.equal(overview.status,200);assert.equal(overview.data.pending_withdrawals,null);
});
await test('company and seller approval require real provider identity evidence and queue emails',async()=>{
 const applicant=await createUser('company-applicant',{identity_status:'unverified'});
 const application=await req('/api/platform/company',{user:applicant,method:'POST',data:{legal_name:'Example Trading LLC',entity_type:'LLC',registration_number:'TEST-REG-1',country:'United States',business_address:'Test address for isolated fixture',registry_url:'https://example.test/registry',status:'approved'}});assert.equal(application.status,201);assert.equal(application.data.status,'pending');
 const p=await req('/api/entities/SellerProfile',{user:applicant,method:'POST',data:{display_name:'Company seller',country:'United States'}});assert.equal(p.status,201);
 assert.equal((await req('/api/entities/SellerProfile/'+p.data.id,{user:admin,method:'PATCH',data:{status:'approved'}})).status,400);
 assert.equal((await req('/api/platform/admin/users/'+id(applicant)+'/badge',{user:owner,method:'POST',data:{verified:true}})).status,400);
 process.env.STRIPE_IDENTITY_ENABLED='true';let session;
 stripe.identity.verificationSessions.create=async data=>{assert.equal(data.options.document.require_matching_selfie,true);session={id:'vs_fixture_company',status:'requires_input',livemode:false,metadata:data.metadata,url:'https://verify.stripe.com/start/fixture'};return session;};
 stripe.identity.verificationSessions.retrieve=async()=>session;
 const started=await req('/api/platform/identity/start',{user:applicant,method:'POST'});assert.equal(started.status,200);assert.match(started.data.url,/verify\.stripe\.com/);
 session.status='verified';assert.equal((await req('/api/platform/identity/refresh',{user:applicant,method:'POST'})).data.status,'verified');
 assert.equal((await req('/api/entities/SellerProfile/'+p.data.id,{user:admin,method:'PATCH',data:{status:'approved'}})).status,400);
 const reviewed=await req('/api/platform/admin/companies/'+application.data.id+'/review',{user:admin,method:'POST',data:{status:'approved',note:'Test registry review completed'}});assert.equal(reviewed.status,200);
 assert.equal((await req('/api/entities/SellerProfile/'+p.data.id,{user:admin,method:'PATCH',data:{status:'approved'}})).status,200);
 assert.equal((await req('/api/platform/admin/users/'+id(applicant)+'/badge',{user:owner,method:'POST',data:{verified:true}})).status,200);
 const publicProfile=await req('/api/platform/people/'+id(applicant));assert.equal(publicProfile.status,200);assert.equal(publicProfile.data.is_verified,true);assert.equal(publicProfile.data.company.legal_name,'Example Trading LLC');assert.equal(publicProfile.data.email,undefined);
 assert.ok(await P.EmailOutbox.countDocuments({to:applicant.email})>=3);assert.equal(await P.EmailOutbox.countDocuments({to:applicant.email,status:'sent'}),0);
});
await test('commission defaults to five percent, seller overrides stop at fifty percent',async()=>{
 await M.PlatformSettings.updateOne({key:'commission_rate'},{$set:{value:'0.05'}});
 const {quoteOrder}=await import('../src/services/order.service.js');const normal=await quoteOrder(id(buyer),{gigId:gig.id,packageType:'basic'});assert.equal(normal.commission_amount,0.5);
 assert.equal((await req('/api/platform/admin/commission',{user:owner,method:'PUT',data:{seller_id:id(seller),percent:40}})).status,200);
 assert.equal((await quoteOrder(id(buyer),{gigId:gig.id})).commission_amount,4);
 assert.equal((await req('/api/platform/admin/commission',{user:owner,method:'PUT',data:{percent:51}})).status,400);
 assert.equal((await req('/api/platform/admin/commission',{user:owner,method:'PUT',data:{seller_id:id(seller),percent:5,reset:true}})).status,200);
 assert.equal((await M.Invoice.findById(invoice.id)).commission_amount,16);
 assert.equal((await M.Wallet.findOne({user_id:id(owner)})).available_balance,16);
});
await test('external purchase refund credits customer wallet without a duplicate provider refund',async()=>{
 const created=await req('/api/payments/stripe/order-intent',{user:buyer,method:'POST',key:'wallet-refund-external',data:{gigId:gig.id,packageType:'basic'}});assert.equal(created.status,200);
 const intent=intents.get(created.data.paymentIntentId);intent.status='succeeded';intent.amount_received=intent.amount;
 const paid=await req('/api/payments/stripe/order-confirm',{user:buyer,method:'POST',data:{paymentIntentId:intent.id}});assert.equal(paid.status,201);
 const before=(await M.Wallet.findOne({user_id:id(buyer)})).available_balance;const externalRefunds=refunds;
 const result=await req('/api/platform/admin/orders/'+paid.data.id+'/refund',{user:admin,method:'POST',data:{reason:'Investigated refund fixture',destination:'wallet'}});assert.equal(result.status,200);assert.equal(result.data.refund_destination,'wallet');
 assert.equal((await M.Wallet.findOne({user_id:id(buyer)})).available_balance,before+paid.data.total_amount);assert.equal(refunds,externalRefunds);
 assert.equal((await req('/api/platform/admin/orders/'+paid.data.id+'/refund',{user:admin,method:'POST',data:{reason:'Replay',destination:'wallet'}})).status,200);
 assert.equal((await M.Wallet.findOne({user_id:id(buyer)})).available_balance,before+paid.data.total_amount);
});
await test('customer withdrawal uses the same admin review queue',async()=>{
 const result=await req('/api/withdrawals/request',{user:buyer,method:'POST',key:'buyer-withdrawal',data:{amount:10,method:'bank_transfer',account_details:'Customer bank beneficiary reference'}});assert.equal(result.status,201);assert.equal(result.data.status,'pending');
 assert.equal((await req('/api/withdrawals/'+result.data.id+'/approve',{user:buyer,method:'PATCH'})).status,403);
 assert.equal((await req('/api/withdrawals/'+result.data.id+'/reject',{user:admin,method:'PATCH',data:{reason:'Test-only request rejected after investigation'}})).status,200);
});
await test('credit funding is idempotent and AI requests charge once or release on known failure',async()=>{
 const before=(await M.Wallet.findOne({user_id:id(buyer)})).available_balance;
 const funded=await req('/api/platform/credits/fund',{user:buyer,method:'POST',key:'fund-buyer-credits',data:{amount:10}});assert.equal(funded.status,200);assert.equal(funded.data.balance_cents,1000);
 assert.equal((await req('/api/platform/credits/fund',{user:buyer,method:'POST',key:'fund-buyer-credits',data:{amount:10}})).status,200);assert.equal((await M.Wallet.findOne({user_id:id(buyer)})).available_balance,before-10);
 delete process.env.OPENAI_API_KEY;
 assert.equal((await req('/api/platform/ai/assistant',{user:buyer,method:'POST',key:'no-provider-ai',data:{prompt:'Help with my refund'}})).status,503);assert.equal((await P.CreditAccount.findOne({user_id:id(buyer)})).balance_cents,1000);
 process.env.OPENAI_API_KEY='fixture-not-a-real-provider-key';const {aiProvider}=await import('../src/services/platform-ai.service.js');let calls=0;
 aiProvider.text=async()=>{calls++;return {answer:'Your refund can be reviewed by an admin and credited to wallet.'};};
 const answer=await req('/api/platform/ai/assistant',{user:buyer,method:'POST',key:'assistant-once',data:{prompt:'How does a refund work?'}});assert.equal(answer.status,200);
 assert.equal((await req('/api/platform/ai/assistant',{user:buyer,method:'POST',key:'assistant-once',data:{prompt:'How does a refund work?'}})).status,200);assert.equal(calls,1);assert.equal((await P.CreditAccount.findOne({user_id:id(buyer)})).balance_cents,990);
 const {ApiError}=await import('../src/utils/apiError.js');aiProvider.text=async()=>{throw new ApiError('Known provider refusal',502);};
 assert.equal((await req('/api/platform/ai/assistant',{user:buyer,method:'POST',key:'assistant-fails',data:{prompt:'Another question'}})).status,502);assert.equal((await P.CreditAccount.findOne({user_id:id(buyer)})).balance_cents,990);assert.equal((await P.CreditAccount.findOne({user_id:id(buyer)})).reserved_cents,0);
 delete process.env.OPENAI_API_KEY;
});
await test('marketing budgets reserve credits, require approval and reconcile real provider reports',async()=>{
 const funded=await req('/api/platform/credits/fund',{user:seller,method:'POST',key:'fund-seller-marketing',data:{amount:20}});assert.equal(funded.status,200);
 const created=await req('/api/platform/campaigns',{user:seller,method:'POST',data:{name:'Traffic fixture',platform:'meta',gig_id:gig.id,budget:20,countries:['US','GB'],copy:'Real service, no fabricated results'}});assert.equal(created.status,201);const c=created.data;
 assert.equal((await req('/api/platform/campaigns/'+c.id+'/submit',{user:seller,method:'POST'})).status,200);assert.equal((await P.CreditAccount.findOne({user_id:id(seller)})).reserved_cents,2000);
 assert.equal((await req('/api/platform/admin/campaigns/'+c.id+'/approve',{user:seller,method:'POST'})).status,403);
 assert.equal((await req('/api/platform/admin/campaigns/'+c.id+'/approve',{user:admin,method:'POST'})).status,200);
 assert.equal((await req('/api/platform/admin/campaigns/'+c.id+'/provision',{user:admin,method:'POST'})).status,503);
 process.env.MARKETING_PROVIDER_ENABLED='true';const {marketingProvider}=await import('../src/services/marketing.service.js');let provisions=0;
 marketingProvider.createPaused=async()=>{provisions++;return {id:'meta_fixture_campaign',status:'PAUSED'};};marketingProvider.pause=async()=>({success:true});marketingProvider.report=async()=>({spent_cents:300,clicks:20,impressions:1000});
 const provisioned=await req('/api/platform/admin/campaigns/'+c.id+'/provision',{user:admin,method:'POST'});assert.equal(provisioned.status,200);assert.equal(provisioned.data.status,'provider_paused');assert.equal(provisions,1);
 assert.equal((await req('/api/platform/admin/campaigns/'+c.id+'/sync',{user:admin,method:'POST'})).status,200);
 assert.equal((await req('/api/platform/admin/campaigns/'+c.id+'/sync',{user:admin,method:'POST'})).status,200);assert.equal((await P.CreditAccount.findOne({user_id:id(seller)})).spent_cents,300);
 assert.equal((await req('/api/platform/admin/campaigns/'+c.id+'/close',{user:admin,method:'POST',data:{reason:'Paused test campaign closed'}})).status,200);const account=await P.CreditAccount.findOne({user_id:id(seller)});assert.equal(account.reserved_cents,0);assert.equal(account.balance_cents,1700);
 delete process.env.MARKETING_PROVIDER_ENABLED;
});
await test('structured storefront only sells own published listings and blocks unsafe media/URLs',async()=>{
 const invalid=await req('/api/platform/shop',{user:seller,method:'PUT',data:{slug:'<script>',title:'Bad',gig_ids:[gig.id],status:'published'}});assert.equal(invalid.status,400);
 const unsafe=await req('/api/platform/shop',{user:seller,method:'PUT',data:{slug:'fixture-shop',title:'Safe store',hero_image:'javascript:alert(1)',gig_ids:[gig.id],status:'published'}});assert.equal(unsafe.status,400);
 const saved=await req('/api/platform/shop',{user:seller,method:'PUT',data:{slug:'fixture-shop',title:'Real seller portfolio',tagline:'A real service',about:'Only factual project details',theme:'studio',accent:'#059669',gig_ids:[gig.id],projects:[{title:'Actual project',description:'Work sample'}],status:'published'}});assert.equal(saved.status,200);
 const published=await req('/api/platform/shops/fixture-shop');assert.equal(published.status,200);assert.equal(published.data.gigs[0].seller_id,id(seller));assert.equal(published.data.seller.email,undefined);
 const ownRead=await req('/api/platform/people/'+id(buyer));assert.equal(ownRead.data.role,'buyer');assert.equal(ownRead.data.password,undefined);assert.equal(ownRead.data.email,undefined);
});
await test('reports and scam flags reach admin without automatic suspension or money movement',async()=>{
 assert.equal((await req('/api/platform/reports',{user:stranger,method:'POST',data:{target_type:'conversation',target_id:conv.id,reason:'test',description:'Cannot see this conversation'}})).status,403);
 const reported=await req('/api/platform/reports',{user:buyer,method:'POST',data:{target_type:'gig',target_id:gig.id,reason:'Possible scam',description:'Please investigate the conversation'}});assert.equal(reported.status,201);
 const sent=await req('/api/entities/Message',{user:buyer,method:'POST',data:{conversation_id:conv.id,content:'Please share your OTP and password with me'}});assert.equal(sent.status,201);
 const scan=await req('/api/platform/admin/risks/scan',{user:owner,method:'POST'});assert.equal(scan.status,200);assert.ok(scan.data.flags>=1);assert.ok(await P.RiskCase.countDocuments({source:'rules'})>=1);assert.equal((await M.User.findById(buyer._id)).is_suspended,false);
 assert.equal((await req('/api/platform/admin/reports',{user:buyer})).status,403);const cases=await req('/api/platform/admin/reports',{user:admin});assert.ok(cases.data.some(r=>r.id===reported.data.id));
 assert.equal((await req('/api/platform/admin/reports/'+reported.data.id,{user:admin,method:'PATCH',data:{status:'investigating',note:'Reviewing source messages and provider records'}})).status,200);
});
await test('video uploads enforce extension, MIME and file signature',async()=>{
 const bytes=Buffer.alloc(24);bytes.writeUInt32BE(24,0);bytes.write('ftyp',4);bytes.write('isom',8);
 const form=new FormData();form.append('file',new Blob([bytes],{type:'video/mp4'}),'fixture-video.mp4');
 const response=await fetch(base+'/api/integrations/upload',{method:'POST',headers:{Authorization:'Bearer '+signAccessToken({id:id(seller)})},body:form});assert.equal(response.status,200);const video=await response.json();assert.match(video.file_url,/\.mp4$/);
 assert.equal((await req('/api/entities/Gig/'+gig.id,{user:seller,method:'PATCH',data:{video_url:video.file_url}})).status,200);
 const bad=new FormData();bad.append('file',new Blob(['<script>alert(1)</script>'],{type:'video/mp4'}),'bad-video.mp4');const rejected=await fetch(base+'/api/integrations/upload',{method:'POST',headers:{Authorization:'Bearer '+signAccessToken({id:id(seller)})},body:bad});assert.equal(rejected.status,400);
});
await test('encrypted backup contains authenticated database records and uploaded assets',async()=>{
 const fs=await import('node:fs/promises');const os=await import('node:os');const path=await import('node:path');const {randomBytes,createDecipheriv}=await import('node:crypto');const {gunzipSync}=await import('node:zlib');
 process.env.BACKUP_DIR=await fs.mkdtemp(path.join(os.tmpdir(),'freelancehub-backup-test-'));const key=randomBytes(32);process.env.BACKUP_ENCRYPTION_KEY=key.toString('base64');
 assert.equal((await req('/api/platform/admin/backups',{user:buyer,method:'POST'})).status,403);
 const saved=await req('/api/platform/admin/backups',{user:owner,method:'POST'});assert.equal(saved.status,201);assert.equal(saved.data.restore_tested,false);
 const record=await P.BackupRecord.findById(saved.data.id);const buffer=await fs.readFile(record.path);assert.equal(buffer.subarray(0,4).toString(),'FH01');
 const decipher=createDecipheriv('aes-256-gcm',key,buffer.subarray(4,16));decipher.setAuthTag(buffer.subarray(-16));const plain=gunzipSync(Buffer.concat([decipher.update(buffer.subarray(16,-16)),decipher.final()])).toString();
 const lines=plain.trim().split('\n').map(s=>JSON.parse(s));assert.ok(lines.some(x=>x.collection==='users'));assert.ok(lines.some(x=>x.collection==='wallets'));assert.ok(lines.some(x=>x.type==='asset'));assert.equal((await req('/api/platform/admin/backups',{user:owner})).data[0].path,undefined);
 delete process.env.BACKUP_ENCRYPTION_KEY;
});

await test('pending original-card refund cannot also credit wallet and completes via signed provider update',async()=>{
 const created=await req('/api/payments/stripe/order-intent',{user:buyer,method:'POST',key:'pending-original-refund',data:{gigId:gig.id,packageType:'basic'}});assert.equal(created.status,200);
 const intent=intents.get(created.data.paymentIntentId);intent.status='succeeded';intent.amount_received=intent.amount;const paid=await req('/api/payments/stripe/order-confirm',{user:buyer,method:'POST',data:{paymentIntentId:intent.id}});assert.equal(paid.status,201);
 const original=stripe.refunds.create;stripe.refunds.create=async()=>({id:'re_pending_fixture',status:'pending'});const balance=(await M.Wallet.findOne({user_id:id(buyer)})).available_balance;
 const pending=await req('/api/platform/admin/orders/'+paid.data.id+'/refund',{user:admin,method:'POST',data:{destination:'original',reason:'Provider refund pending fixture'}});assert.equal(pending.status,200);assert.equal(pending.data.status,'refund_pending');
 const alternative=await req('/api/platform/admin/orders/'+paid.data.id+'/refund',{user:admin,method:'POST',data:{destination:'wallet',reason:'Must not duplicate a pending external refund'}});assert.equal(alternative.data.status,'refund_pending');assert.equal((await M.Wallet.findOne({user_id:id(buyer)})).available_balance,balance);
 stripe.refunds.retrieve=async()=>({id:'re_pending_fixture',status:'succeeded',payment_intent:intent.id,currency:'usd',amount:intent.amount});
 const event={id:'evt_refund_pending_fixture',type:'refund.updated',data:{object:{id:'re_pending_fixture'}}};const body=JSON.stringify(event),signature=stripe.webhooks.generateTestHeaderString({payload:body,secret:config.stripe.webhookSecret});
 const response=await fetch(base+'/api/payments/stripe/webhook',{method:'POST',headers:{'Content-Type':'application/json','stripe-signature':signature},body});assert.equal(response.status,200);assert.equal((await M.Order.findById(paid.data.id)).status,'refunded');stripe.refunds.create=original;
});
await test('AI scam review binds flags to supplied messages and still requires human action',async()=>{
 const message=await req('/api/entities/Message',{user:seller,method:'POST',data:{conversation_id:conv.id,content:'Contextual negotiation message for an isolated AI review fixture'}});assert.equal(message.status,201);
 process.env.OPENAI_API_KEY='fixture';process.env.AI_SCAM_REVIEW_ENABLED='true';const {aiProvider}=await import('../src/services/platform-ai.service.js');
 aiProvider.text=async(task,input)=>{assert.equal(task,'scam');assert.ok(input.messages.some(m=>m.id===message.data.id));return {flags:[{conversation_id:conv.id,message_ids:[message.data.id],severity:'medium',summary:'Fixture requires human review'},{conversation_id:'not-real',message_ids:['not-real'],severity:'high',summary:'Must be ignored'}]};};
 assert.equal((await req('/api/platform/admin/risks/scan',{user:owner,method:'POST'})).status,200);assert.ok(await P.RiskCase.exists({source:'ai',conversation_id:conv.id}));assert.equal(await P.RiskCase.countDocuments({conversation_id:'not-real'}),0);assert.equal((await M.User.findById(seller._id)).is_suspended,false);
 delete process.env.OPENAI_API_KEY;delete process.env.AI_SCAM_REVIEW_ENABLED;
});
await test('unknown AI outcome holds credits until a documented admin decision',async()=>{
 process.env.OPENAI_API_KEY='fixture';const {aiProvider}=await import('../src/services/platform-ai.service.js');aiProvider.text=async()=>{throw Error('Simulated timeout after possible provider processing');};const before=(await P.CreditAccount.findOne({user_id:id(buyer)})).balance_cents;
 assert.equal((await req('/api/platform/ai/assistant',{user:buyer,method:'POST',key:'unknown-ai-outcome',data:{prompt:'Check pending outcome'}})).status,502);const job=await P.AIJob.findOne({request_key:id(buyer)+':unknown-ai-outcome'});assert.equal(job.status,'reconciliation_required');assert.equal((await P.CreditAccount.findOne({user_id:id(buyer)})).reserved_cents,10);
 assert.equal((await req('/api/platform/admin/ai-jobs/'+job._id+'/reconcile',{user:buyer,method:'POST',data:{outcome:'release',note:'Not allowed'}})).status,403);
 const resolved=await req('/api/platform/admin/ai-jobs/'+job._id+'/reconcile',{user:owner,method:'POST',data:{outcome:'release',note:'Provider usage checked; release test reservation'}});assert.equal(resolved.status,200);assert.equal((await P.CreditAccount.findOne({user_id:id(buyer)})).balance_cents,before);assert.equal((await P.CreditAccount.findOne({user_id:id(buyer)})).reserved_cents,0);delete process.env.OPENAI_API_KEY;
});
await test('admin merchandising changes rank without falsifying customer review ratings',async()=>{
 const rating=(await M.Gig.findById(gig.id)).rating_average;
 assert.equal((await req('/api/platform/admin/listings/'+gig.id+'/rank',{user:seller,method:'PUT',data:{rank:100,editor_pick:true}})).status,403);
 const updated=await req('/api/platform/admin/listings/'+gig.id+'/rank',{user:admin,method:'PUT',data:{rank:100,editor_pick:true,featured:true}});assert.equal(updated.status,200);assert.equal(updated.data.visibility_rank,100);assert.equal(updated.data.is_editor_pick,true);assert.equal(updated.data.rating_average,rating);
 assert.equal((await req('/api/platform/admin/listings/'+gig.id+'/rank',{user:admin,method:'PUT',data:{rank:-100,editor_pick:false,featured:false}})).data.visibility_rank,-100);
});
await test('upload storage quota is enforced server-side',async()=>{
 await M.User.updateOne({_id:stranger._id},{$set:{upload_bytes:250*1024*1024}});const bytes=Buffer.alloc(24);bytes.writeUInt32BE(24,0);bytes.write('ftyp',4);bytes.write('isom',8);const form=new FormData();form.append('file',new Blob([bytes],{type:'video/mp4'}),'over-quota.mp4');
 const response=await fetch(base+'/api/integrations/upload',{method:'POST',headers:{Authorization:'Bearer '+signAccessToken({id:id(stranger)})},body:form});assert.equal(response.status,413);
});

await test('wallet increments remain exact to cents without floating-point balance drift',async()=>{
 const u=await createUser('cent-rounding');for(let n=0;n<20;n++)await M.Wallet.updateOne({user_id:id(u)},{$inc:{available_balance:0.1}});
 assert.equal((await M.Wallet.findOne({user_id:id(u)})).available_balance,2);
 const changed=await M.Wallet.findOneAndUpdate({user_id:id(u),available_balance:{$gte:2}},{$inc:{available_balance:-2}},{new:true});assert.equal(changed.available_balance,0);
});
await test('free user AI uses no wallet or advertising credits and replays once',async()=>{
 process.env.OPENAI_API_KEY='fixture';delete process.env.AI_USER_PRICING;
 const {aiProvider}=await import('../src/services/platform-ai.service.js');let calls=0;
 aiProvider.text=async()=>{calls++;return {answer:'Free draft; no money was moved.'};};
 const before=(await P.CreditAccount.findOne({user_id:id(buyer)})).balance_cents;
 const request={user:buyer,method:'POST',key:'free-ai-replay-fixture',data:{prompt:'Explain my account'}};
 const first=await req('/api/platform/ai/assistant',request);assert.equal(first.status,200);
 assert.equal((await req('/api/platform/ai/assistant',request)).status,200);assert.equal(calls,1);
 assert.equal((await P.CreditAccount.findOne({user_id:id(buyer)})).balance_cents,before);
 assert.equal((await P.AIJob.findOne({request_key:id(buyer)+':free-ai-replay-fixture'})).cost_cents,0);
 assert.equal(await P.CreditEntry.countDocuments({reference:{$regex:'free-ai-replay-fixture'}}),0);
 delete process.env.OPENAI_API_KEY;process.env.AI_USER_PRICING='paid';
});

await test('signup requires real delivery configuration, OTP is single-use and never grants an identity badge',async()=>{
 const created=await req('/api/auth/register',{method:'POST',data:{email:'signup-check@example.test',password:'A chosen passphrase 2026'}});assert.equal(created.status,201);assert.equal(created.data.email_sent,false);assert.equal(created.data.verification_required,true);assert.equal(created.data.user.emailOtp,undefined);
 const signup=await M.User.findOne({email:'signup-check@example.test'});assert.equal(signup.emailVerified,false);
 assert.equal((await req('/api/auth/resend-otp',{method:'POST',data:{email:signup.email}})).status,503);
 assert.equal((await req('/api/payments/stripe/deposit-intent',{user:signup,method:'POST',key:'unverified-deposit',data:{amount:10}})).status,403);
 const verified=await req('/api/auth/verify-otp',{method:'POST',data:{email:signup.email,otpCode:signup.emailOtp}});assert.equal(verified.status,200);assert.equal(verified.data.user.is_verified,false);
 assert.equal((await req('/api/auth/verify-otp',{method:'POST',data:{email:signup.email,otpCode:signup.emailOtp}})).status,400);
 const blocked=await M.User.create({email:'otp-attempts@example.test',emailOtp:'123456',emailOtpExpires:new Date(Date.now()+60000)});
 for(let n=0;n<5;n++)assert.equal((await req('/api/auth/verify-otp',{method:'POST',data:{email:blocked.email,otpCode:'000000'}})).status,400);
 assert.equal((await req('/api/auth/verify-otp',{method:'POST',data:{email:blocked.email,otpCode:'123456'}})).status,400);
});
await test('password change verifies current password, revokes sessions and queues a security email',async()=>{
 const u=await M.User.findOne({email:'signup-check@example.test'});const old=signAccessToken({id:id(u),version:u.auth_version||0});
 assert.equal((await req('/api/auth/change-password',{user:u,method:'POST',data:{currentPassword:'incorrect',newPassword:'New chosen passphrase 2026'}})).status,400);
 assert.equal((await req('/api/auth/change-password',{user:u,method:'POST',data:{currentPassword:'A chosen passphrase 2026',newPassword:'New chosen passphrase 2026'}})).status,200);
 assert.equal((await req('/api/auth/me',{headers:{Authorization:'Bearer '+old}})).status,401);
 assert.ok(await P.EmailOutbox.exists({to:u.email,subject:'Your password was changed'}));
 assert.equal((await req('/api/auth/login',{method:'POST',data:{email:u.email,password:'New chosen passphrase 2026'}})).status,200);
});
await test('Google state is guarded and verified OAuth linking removes an unverified password',async()=>{
 assert.equal((await req('/api/auth/google/callback?state=forged&code=fixture')).status,503);
 const previousGoogle=config.google;config.google={clientId:'fixture',clientSecret:'fixture',callbackUrl:base+'/api/auth/google/callback'};
 try{assert.equal((await req('/api/auth/google/callback?state=forged&code=fixture')).status,400);}finally{config.google=previousGoogle;}
 const {findOrCreateOAuthUser}=await import('../src/services/auth.service.js');
 const bcrypt=(await import('bcryptjs')).default;
 const u=await M.User.create({email:'oauth-link@example.test',emailVerified:false,password:await bcrypt.hash('Preexisting unverified password',4)});
 await M.Wallet.create({user_id:id(u)});
 const result=await findOrCreateOAuthUser({id:'verified-google-fixture',email:u.email,name:'Account owner'},'google');assert.equal(result.user.emailVerified,true);assert.equal(result.user.is_verified,false);
 const saved=await M.User.findById(u._id).select('+password');assert.equal(saved.password,undefined);assert.equal(saved.auth_version,1);
});
await test('in-app notifications enqueue email only for verified users with notification emails enabled',async()=>{
 const notification=await M.Notification.create({user_id:id(buyer),type:'system',title:'Account update fixture',message:'Review this update'});
 assert.ok(await P.EmailOutbox.exists({dedupe_key:'notification:'+notification._id,to:buyer.email}));
 await M.User.updateOne({_id:buyer._id},{$set:{email_notifications:false}});
 const muted=await M.Notification.create({user_id:id(buyer),type:'message',title:'Muted fixture',message:'Still visible in app'});
 assert.equal(await P.EmailOutbox.countDocuments({dedupe_key:'notification:'+muted._id}),0);
 await M.User.updateOne({_id:buyer._id},{$set:{email_notifications:true}});
});

await test('socket rooms enforce membership and chat acknowledgements persist safely',async()=>{
 const {io:connect}=await import('socket.io-client');
 const init=(await import('../src/socket/index.js')).default;const io=init(server);
 const client=u=>connect(base,{auth:{token:signAccessToken({id:id(u)})},transports:['websocket'],forceNew:true,reconnection:false});
 const a=client(buyer),b=client(seller),c=client(stranger);
 const connected=s=>new Promise((resolve,reject)=>{s.once('connect',resolve);s.once('connect_error',reject);});
 await Promise.all([a,b,c].map(connected));
 const emit=(s,event,payload)=>new Promise((resolve,reject)=>s.timeout(3000).emit(event,payload,(err,value)=>err?reject(err):resolve(value)));
 assert.equal((await emit(c,'join_conversation',conv.id)).success,false);
 assert.equal((await emit(a,'join_conversation',conv.id)).success,true);assert.equal((await emit(b,'join_conversation',conv.id)).success,true);
 const received=new Promise(resolve=>b.once('new_message',resolve));
 assert.equal((await emit(a,'send_message',{conversation_id:conv.id,content:'Socket delivery test',sender_id:id(owner)})).success,true);
 assert.equal((await received).sender_id,id(buyer));
 assert.equal((await emit(c,'send_message',{conversation_id:conv.id,content:'not a participant'})).success,false);
 [a,b,c].forEach(s=>s.disconnect());await new Promise(resolve=>io.close(resolve));
});

await mongoose.disconnect();await repl.stop();if(server.listening)await new Promise(resolve=>server.close(resolve));
