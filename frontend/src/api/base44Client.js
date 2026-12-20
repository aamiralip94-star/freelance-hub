const TOKEN_KEY = 'base44_access_token';
const TOKEN_KEY_ALT = 'token';

const getToken = () => localStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY_ALT);

const setToken = (token) => {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_KEY_ALT, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY_ALT);
  }
};

class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

const request = async (url, options = {}) => {
  const financial = /\/checkout|deposit-intent|order-intent|withdrawals\/request|paypal\/order|pay-wallet/.test(url);
  let pendingKey;
  if(financial && options.method && options.method!=='GET') {
    pendingKey='pending:'+url+':'+(localStorage.getItem(TOKEN_KEY)||'guest')+':'+(options.body||'');
    let key=sessionStorage.getItem(pendingKey);
    if(!key){key=crypto.randomUUID();sessionStorage.setItem(pendingKey,key);}
    options={...options,headers:{...options.headers,'Idempotency-Key':key}};
  }
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
    headers['X-Access-Token'] = token;
  }

  const res = await fetch(url, { ...options, headers, credentials: 'include' });
  let data;
  const contentType = res.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  if (!res.ok) {
    throw new ApiError(data?.message || data?.error || 'Request failed', res.status, data);
  }
  if(pendingKey)sessionStorage.removeItem(pendingKey);
  return data;
};

const createEntityApi = (entityName) => ({
  list: (sort = '-created_date', limit = 50) =>
    request(`/api/entities/${entityName}/list?sort=${encodeURIComponent(sort)}&limit=${limit}`),

  filter: (criteria, sort = '-created_date', limit = 50) =>
    request(`/api/entities/${entityName}/filter`, {
      method: 'POST',
      body: JSON.stringify({ criteria, sort, limit }),
    }),

  get: (id) => request(`/api/entities/${entityName}/${id}`),

  create: (data) =>
    request(`/api/entities/${entityName}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  update: (id, data) =>
    request(`/api/entities/${entityName}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  delete: (id) =>
    request(`/api/entities/${entityName}/${id}`, {
      method: 'DELETE',
    }),
});

const entityNames = [
  'Invoice', 'User', 'SellerProfile', 'BuyerProfile', 'Category', 'Gig', 'Order', 'OrderMilestone',
  'Wallet', 'Transaction', 'Payment', 'Withdrawal', 'Review', 'Dispute', 'Conversation',
  'Message', 'Favorite', 'Notification', 'PlatformSettings', 'SupportTicket', 'Blog',
  'Coupon', 'ActivityLog',
];

const entities = {};
for (const name of entityNames) {
  entities[name] = createEntityApi(name);
}

export const base44 = {
  aiOS: {
    request: (path, method = 'GET', data) =>
      request('/api/ai-os' + path, {
        method,
        ...(data === undefined ? {} : { body: JSON.stringify(data) }),
      }),
    download: async (path, filename) => {
      const r = await fetch('/api/ai-os' + path, {
        headers: { Authorization: 'Bearer ' + getToken() },
        credentials: 'include',
      });
      if (!r.ok) {
        let msg = 'Download failed';
        try { const j = await r.json(); msg = j.message || msg; } catch {}
        throw new Error(msg);
      }
      const url = URL.createObjectURL(await r.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  },
  platform:{downloadBackup:async id=>{const r=await fetch('/api/platform/admin/backups/'+id+'/download',{headers:{Authorization:'Bearer '+getToken()}});if(!r.ok)throw new Error('Backup download failed');const url=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=url;a.download='backup-'+id+'.fhbackup';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);},request:(path,method='GET',data,key)=>request('/api/platform'+path,{method,...(data===undefined?{}:{body:JSON.stringify(data)}),headers:key?{'Idempotency-Key':key}:{}})},
  auth: {
    hasToken: () => !!getToken(),
    me: () => request('/api/auth/me'),
    changePassword:data=>request('/api/auth/change-password',{method:'POST',body:JSON.stringify(data)}),

    loginViaEmailPassword: async (email, password) => {
      const result = await request('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      if (result.access_token) setToken(result.access_token);
      return result;
    },

    register: async ({ email, password, full_name }) => {
      const result = await request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, full_name }),
      });
      if (result.access_token) setToken(result.access_token);
      return result;
    },

    verifyOtp: ({ email, otpCode }) =>
      request('/api/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ email, otpCode }),
      }),

    resendOtp: (email) =>
      request('/api/auth/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),

    setToken: (token) => {
      setToken(token);
    },

    resetPasswordRequest: (email) =>
      request('/api/auth/reset-password-request', {
        method: 'POST',
        body: JSON.stringify({ email }),
      }),

    resetPassword: ({ resetToken, newPassword }) =>
      request('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ resetToken, newPassword }),
      }),

    updateMe: (data) =>
      request('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),

    logout: (redirectUrl) => {
      setToken(null);
      if (redirectUrl) {
        window.location.href = typeof redirectUrl === 'string' ? redirectUrl : '/login';
      }
    },

    redirectToLogin: (fromUrl) => {
      const url = `/login${fromUrl ? `?from_url=${encodeURIComponent(fromUrl)}` : ''}`;
      window.location.href = url;
    },
  },

  entities,

  api: {
    onboardStripeSeller:()=>request('/api/withdrawals/connect/onboard',{method:'POST'}),
    getStatistics:()=>request('/api/apps/public/statistics'),
    getPayPalConfig:()=>request('/api/payments/paypal/config'),
    createPayPalOrder:data=>request('/api/payments/paypal/order',{method:'POST',body:JSON.stringify(data)}),
    capturePayPalOrder:paypalOrderId=>request('/api/payments/paypal/capture',{method:'POST',body:JSON.stringify({paypalOrderId})}),
    getInvoices: id => request('/api/messages/conversation/'+id+'/invoices'),
    createInvoice: (id,data) => request('/api/messages/conversation/'+id+'/invoices',{method:'POST',body:JSON.stringify(data)}),
    acceptInvoice: id => request('/api/messages/invoices/'+id+'/accept',{method:'POST'}),
    payInvoiceWallet: id => request('/api/messages/invoices/'+id+'/pay-wallet',{method:'POST'}),
    analyzeConversation: (id,useAI=false) => request('/api/messages/conversation/'+id+'/analysis',{method:useAI?'POST':'GET'}),
    reconcileWithdrawal: (id,data) => request('/api/withdrawals/'+id+'/reconcile',{method:'POST',body:JSON.stringify(data)}),
    checkout: (data) =>
      request('/api/orders/checkout', { method: 'POST', body: JSON.stringify(data) }),
    getStripeConfig: () => request('/api/payments/stripe/config'),
    createDepositIntent: (amount) =>
      request('/api/payments/stripe/deposit-intent', { method: 'POST', body: JSON.stringify({ amount }) }),
    confirmDeposit: (paymentIntentId) =>
      request('/api/payments/stripe/deposit-confirm', { method: 'POST', body: JSON.stringify({ paymentIntentId }) }),
    createOrderIntent: (data) =>
      request('/api/payments/stripe/order-intent', { method: 'POST', body: JSON.stringify(data) }),
    confirmOrderPayment: (data) =>
      request('/api/payments/stripe/order-confirm', { method: 'POST', body: JSON.stringify(data) }),
    startConversation: (data) =>
      request('/api/messages/conversation/start', { method: 'POST', body: JSON.stringify(data) }),
    requestWithdrawal: (data) =>
      request('/api/withdrawals/request', { method: 'POST', body: JSON.stringify(data) }),
    approveWithdrawal: (id) =>
      request(`/api/withdrawals/${id}/approve`, { method: 'PATCH' }),
    rejectWithdrawal: (id, reason) =>
      request(`/api/withdrawals/${id}/reject`, { method: 'PATCH', body: JSON.stringify({ reason }) }),
    getCategories: () => request('/api/search/categories'),
    searchGigs: (params) =>
      request(`/api/search/gigs?${new URLSearchParams(params)}`),
    getUserPublic: (id) => request(`/api/search/users/${id}`),
    guardianScan: (data) =>
      request('/api/guardian/scan', { method: 'POST', body: JSON.stringify(data || {}) }),
    guardianStatus: () => request('/api/guardian/status'),
  },

  integrations: {
    Core: {
      UploadFile: async ({ file }) => {
        const token = getToken();
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch('/api/integrations/upload', {
          method: 'POST',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: formData,
          credentials: 'include',
        });
        const data = await res.json();
        if (!res.ok) throw new ApiError(data.message || 'Upload failed', res.status, data);
        return data;
      },
    },
  },
};

export default base44;
