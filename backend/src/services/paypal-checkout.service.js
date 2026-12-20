import { randomUUID } from 'node:crypto';
import { PaymentAttempt, Order } from '../models/index.js';
import { ApiError, formatDoc } from '../utils/apiError.js';
import { quoteOrder, processCheckout } from './order.service.js';
import config from '../config/index.js';
const apiBase=()=>process.env.PAYPAL_ENV==='live'?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com';
export const paypalApi={request:async(path,method='GET',data,key)=>{
 if(!process.env.PAYPAL_CLIENT_ID||!process.env.PAYPAL_CLIENT_SECRET)throw new ApiError('PayPal is not configured',503);
 const auth=await fetch(apiBase()+'/v1/oauth2/token',{method:'POST',signal:AbortSignal.timeout(20000),headers:{Authorization:'Basic '+Buffer.from(process.env.PAYPAL_CLIENT_ID+':'+process.env.PAYPAL_CLIENT_SECRET).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
 if(!auth.ok)throw new ApiError('PayPal authentication failed',502);
 const token=await auth.json();
 const res=await fetch(apiBase()+path,{method,signal:AbortSignal.timeout(25000),headers:{Authorization:'Bearer '+token.access_token,'Content-Type':'application/json',...(key?{'PayPal-Request-Id':key}:{}),Prefer:'return=representation'},body:data===undefined?undefined:JSON.stringify(data)});
 const result=await res.json();if(!res.ok)throw new ApiError('PayPal request could not be confirmed. Check provider status before retrying.',502);return result;
}};
export const getPayPalConfig=()=>({enabled:!!(process.env.PAYPAL_CLIENT_ID&&process.env.PAYPAL_CLIENT_SECRET&&process.env.PAYPAL_CHECKOUT_ENABLED==='true'),environment:process.env.PAYPAL_ENV==='live'?'live':'sandbox'});
export async function createPayPalOrder(userId,options){
 if(!getPayPalConfig().enabled)throw new ApiError('PayPal checkout is disabled',503);
 const quote=await quoteOrder(userId,options);
 const request_key=`paypal:${userId}:${options.requestKey||randomUUID()}`;
 if(request_key.length>250)throw new ApiError('Invalid idempotency key',400);
 let attempt=options.invoiceId?await PaymentAttempt.findOne({invoice_id:options.invoiceId}):await PaymentAttempt.findOne({request_key});
 if(attempt&&attempt.provider!=='paypal')throw new ApiError('Invoice has a Stripe payment in progress',409);
 if(!attempt)attempt=await PaymentAttempt.create({request_key,user_id:userId,kind:'order',provider:'paypal',quote,amount:quote.total_amount,invoice_id:options.invoiceId});
 if(attempt.amount!==quote.total_amount||attempt.quote.gig_id!==quote.gig_id)throw new ApiError('Idempotency details mismatch',409);
 const created=attempt.provider_ref?await paypalApi.request('/v2/checkout/orders/'+attempt.provider_ref):await paypalApi.request('/v2/checkout/orders','POST',{intent:'CAPTURE',purchase_units:[{reference_id:String(attempt._id),custom_id:String(attempt._id),amount:{currency_code:'USD',value:attempt.amount.toFixed(2)}}],payment_source:{paypal:{experience_context:{user_action:'PAY_NOW',return_url:config.clientUrl+'/checkout?paypal_return=1'+(options.invoiceId?'&invoice='+encodeURIComponent(options.invoiceId):'&gig='+encodeURIComponent(quote.gig_id)+'&package='+quote.package_type),cancel_url:config.clientUrl+'/checkout?cancelled=1&gig='+encodeURIComponent(quote.gig_id)}}}},'create:'+attempt._id);
 attempt.provider_ref=created.id;await attempt.save();
 const approve=created.links?.find(l=>['payer-action','approve'].includes(l.rel))?.href;
 if(approve){const u=new URL(approve);if(u.protocol!=='https:'||!['www.paypal.com','www.sandbox.paypal.com'].includes(u.hostname))throw new ApiError('Unexpected PayPal approval address',502);}
 return {approvalUrl:approve,paypalOrderId:created.id,amount:attempt.amount,status:created.status};
}
export async function confirmPayPalOrder(userId,paypalOrderId){
 const attempt=await PaymentAttempt.findOne({provider_ref:paypalOrderId,user_id:userId,provider:'paypal'});
 if(!attempt)throw new ApiError('PayPal order not found',404);
 if(attempt.status==='completed'&&attempt.order_id)return formatDoc(await Order.findById(attempt.order_id));
 let details=await paypalApi.request('/v2/checkout/orders/'+encodeURIComponent(paypalOrderId));
 if(details.status==='APPROVED')details=await paypalApi.request('/v2/checkout/orders/'+encodeURIComponent(paypalOrderId)+'/capture','POST',{},'capture:'+attempt._id);
 const units=details.purchase_units||[];const captures=units.flatMap(u=>u.payments?.captures||[]);
 if(details.status!=='COMPLETED'||units.length!==1||units[0].custom_id!==String(attempt._id)||units[0].amount?.currency_code!=='USD'||Math.round(Number(units[0].amount.value)*100)!==Math.round(attempt.amount*100)||captures.length!==1||captures[0].status!=='COMPLETED'||captures[0].amount.currency_code!=='USD'||Math.round(Number(captures[0].amount.value)*100)!==Math.round(attempt.amount*100))throw new ApiError('PayPal payment has not been verified; do not pay again until status is checked',409);
 attempt.capture_ref=captures[0].id;await attempt.save();
 return processCheckout(userId,{paymentMethod:'paypal',stripePaymentIntentId:paypalOrderId,verifiedPayment:true});
}
export async function refundPayPal(captureId,amount){
 const refund=await paypalApi.request('/v2/payments/captures/'+encodeURIComponent(captureId)+'/refund','POST',{amount:{currency_code:'USD',value:amount.toFixed(2)}},'refund:'+captureId);
 if(refund.status!=='COMPLETED')throw new ApiError('PayPal refund is pending reconciliation',409);return refund;
}
export async function paypalWebhook(headers,event){
 if(!process.env.PAYPAL_WEBHOOK_ID)throw new ApiError('PayPal webhook is not configured',503);
 const verified=await paypalApi.request('/v1/notifications/verify-webhook-signature','POST',{auth_algo:headers['paypal-auth-algo'],cert_url:headers['paypal-cert-url'],transmission_id:headers['paypal-transmission-id'],transmission_sig:headers['paypal-transmission-sig'],transmission_time:headers['paypal-transmission-time'],webhook_id:process.env.PAYPAL_WEBHOOK_ID,webhook_event:event});
 if(verified.verification_status!=='SUCCESS')throw new ApiError('Invalid PayPal webhook',400);
 if(event.event_type==='PAYMENT.CAPTURE.COMPLETED'){
  const ref=event.resource?.supplementary_data?.related_ids?.order_id;
  const attempt=await PaymentAttempt.findOne({provider_ref:ref,provider:'paypal'});if(!attempt)throw new ApiError('Unknown PayPal order; reconciliation required',409);
  await confirmPayPalOrder(attempt.user_id,ref);
 }
 return {received:true};
}
