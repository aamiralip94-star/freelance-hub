import config from '../config/index.js';
import { ApiError } from '../utils/apiError.js';

const getPayPalApi = () => process.env.PAYPAL_ENV === 'live'
  ? 'https://api-m.paypal.com'
  : 'https://api-m.sandbox.paypal.com';

const getPayPalCredentials = async () => {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET;
  if (clientId && clientSecret) return { clientId, clientSecret };

  return null;

};

const getAccessToken = async () => {
  const creds = await getPayPalCredentials();
  if (!creds) throw new ApiError('PayPal is not configured', 501);

  const auth = Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString('base64');
  const res = await fetch(`${getPayPalApi()}/v1/oauth2/token`, {
    signal: AbortSignal.timeout(20000),
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`, 
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  const data = await res.json();
  if (!res.ok) throw new ApiError(data.error_description || 'PayPal auth failed', 502);
  return data.access_token;
};

export const sendPayPalPayout = async ({ recipientEmail, amount, note, senderBatchId }) => {
  const token = await getAccessToken();
  const res = await fetch(`${getPayPalApi()}/v1/payments/payouts`, {
    signal: AbortSignal.timeout(20000),
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'PayPal-Request-Id': senderBatchId,
    },
    body: JSON.stringify({
      sender_batch_header: {
        sender_batch_id: senderBatchId,
        email_subject: 'You have a payout from FreelanceHub',
        email_message: note || 'Your withdrawal has been processed.',
      },
      items: [{
        recipient_type: 'EMAIL',
        amount: { value: amount.toFixed(2), currency: 'USD' },
        receiver: recipientEmail,
        note: note || 'FreelanceHub withdrawal',
        sender_item_id: senderBatchId,
      }],
    }),
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data.message || data.details?.[0]?.issue || 'PayPal payout failed';
    throw new ApiError(msg, 502);
  }
  return data;
};

export const isPayPalConfigured = async () => !!(await getPayPalCredentials());

export async function getPayPalPayout(id){const token=await getAccessToken();const res=await fetch(`${getPayPalApi()}/v1/payments/payouts/${encodeURIComponent(id)}?page_size=100`,{headers:{Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(20000)});if(!res.ok)throw new ApiError('PayPal reconciliation unavailable',502);return res.json();}
