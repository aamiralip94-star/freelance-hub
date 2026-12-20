import mongoose from 'mongoose';
mongoose.set('autoIndex',false);

const timestamps = {
  timestamps: {
    createdAt: 'createdAt',
    updatedAt: 'updatedAt',
  },
};

const packageSchema = {
  name: String,
  description: String,
  price: { type: Number, default: 0 },
  delivery_days: { type: Number, default: 3 },
  revisions: { type: Number, default: 1 },
  features: [String],
};

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, select: false },
    full_name: { type: String, default: '' },
    role: {
      type: String,
      enum: ['buyer', 'seller', 'admin', 'support', 'moderator'],
      default: 'buyer',
    },
    avatar_url: String,
    phone: String,
    upload_bytes:{type:Number,default:0,min:0,select:false},
    country: String,
    is_seller: { type: Boolean, default: false },
    is_owner: { type: Boolean, default: false, immutable: true },
    admin_scope:{type:[String],default:null},
    identity_status:{type:String,enum:['unverified','requires_input','processing','verified','canceled'],default:'unverified'},
    identity_verified_at:Date,
    is_verified: { type: Boolean, default: false },
    is_suspended: { type: Boolean, default: false },
    seller_profile_id: String,
    last_login: Date,
    emailVerified: { type: Boolean, default: false },
    auth_version: { type: Number, default: 0 },
    emailVerificationToken: String,
    emailVerificationExpires: Date,
    emailOtp: String,
    emailOtpAttempts:{type:Number,default:0},
    email_notifications:{type:Boolean,default:true},
    emailOtpExpires: Date,
    passwordResetToken: String,
    passwordResetExpires: Date,
    googleId: String,
    githubId: String,
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: String,
    refreshTokens: [String],
    preferredLanguage: { type: String, default: 'en' },
    preferredCurrency: { type: String, default: 'USD' },
    loginHistory: [
      {
        ip: String,
        userAgent: String,
        device: String,
        loggedAt: Date,
      },
    ],
  },
  timestamps
);

const sellerProfileSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true },
    display_name: { type: String, required: true },
    tagline: String,
    bio: String,
    avatar_url: String,
    cover_url: String,
    skills: [String],
    languages: [String],
    country: String,
    city: String,
    level: {
      type: String,
      enum: ['new', 'level_1', 'level_2', 'top_rated', 'pro'],
      default: 'new',
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'suspended'],
      default: 'pending',
    },
    is_verified: { type: Boolean, default: false },
    is_available: { type: Boolean, default: true },
    vacation_mode: { type: Boolean, default: false },
    response_time_hours: { type: Number, default: 24 },
    completion_rate: { type: Number, default: 100 },
    rating_average: { type: Number, default: 0 },
    total_reviews: { type: Number, default: 0 },
    total_orders: { type: Number, default: 0 },
    total_earnings: { type: Number, default: 0 },
    member_since: { type: Date, default: Date.now },
    portfolio_urls: [String],
    education: [{ school: String, degree: String, year: Number }],
    certifications: [{ name: String, issuer: String, year: Number }],
    commission_rate:{type:Number,min:0,max:0.5,default:null},
    visibility_rank:{type:Number,default:0},
    paypal_email: String,
    stripe_connect_id: String,
  },
  timestamps
);

const categorySchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    description: String,
    icon: String,
    image_url: String,
    parent_id: String,
    order: { type: Number, default: 0 },
    is_active: { type: Boolean, default: true },
    gig_count: { type: Number, default: 0 },
  },
  timestamps
);

const gigSchema = new mongoose.Schema(
  {
    seller_id: { type: String, required: true, index: true },
    seller_profile_id: String,
    title: { type: String, required: true },
    slug: String,
    description: String,
    category_id: String,
    subcategory_id: String,
    tags: [String],
    status: {
      type: String,
      enum: ['draft', 'pending_review', 'published', 'paused', 'rejected', 'featured'],
      default: 'draft',
    },
    images: [String],
    video_url: String,
    packages: {
      basic: packageSchema,
      standard: packageSchema,
      premium: packageSchema,
    },
    requirements: [
      {
        question: String,
        type: { type: String, enum: ['text', 'file', 'choice'], default: 'text' },
        required: Boolean,
        options: [String],
      },
    ],
    faq: [{ question: String, answer: String }],
    rating_average: { type: Number, default: 0 },
    total_reviews: { type: Number, default: 0 },
    total_orders: { type: Number, default: 0 },
    impressions: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    favorites_count: { type: Number, default: 0 },
    is_featured: { type: Boolean, default: false },
    visibility_rank:{type:Number,default:0},
    is_editor_pick:{type:Boolean,default:false},
  },
  timestamps
);

const orderSchema = new mongoose.Schema(
  {
    order_number: String,
    buyer_id: { type: String, required: true, index: true },
    seller_id: { type: String, required: true, index: true },
    gig_id: { type: String, required: true },
    gig_title: String,
    package_type: { type: String, enum: ['basic', 'standard', 'premium'], default: 'basic' },
    price: { type: Number, required: true },
    service_fee: { type: Number, default: 0 },
    total_amount: { type: Number, default: 0 },
    commission_amount: { type: Number, default: 0 },
    seller_earnings: { type: Number, default: 0 },
    status: {
      type: String,
      enum: [
        'pending',
        'requirements_pending',
        'in_progress',
        'delivered',
        'revision',
        'completed',
        'cancelled',
        'refunded',
        'refund_pending',
        'disputed',
      ],
      default: 'pending',
    },
    delivery_days: Number,
    revisions_allowed: { type: Number, default: 1 },
    revisions_used: { type: Number, default: 0 },
    due_date: Date,
    delivered_at: Date,
    completed_at: Date,
    cancelled_at: Date,
    requirements: [{ question: String, answer: String, files: [String] }],
    deliverables: [{ message: String, files: [String], delivered_at: Date }],
    cancellation_reason: String,
    refund_destination:{type:String,enum:['wallet','original']},
    is_escrow_locked: { type: Boolean, default: false },
    is_escrow_released: { type: Boolean, default: false },
    timeline: [{ event: String, description: String, timestamp: Date, actor: String }],
  },
  timestamps
);

const walletSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, unique: true },
    available_balance: { type: Number, default: 0 },
    pending_balance: { type: Number, default: 0 },
    escrow_balance: { type: Number, default: 0 },
    total_earned: { type: Number, default: 0 },
    total_withdrawn: { type: Number, default: 0 },
    total_spent: { type: Number, default: 0 },
    currency: { type: String, default: 'USD' },
  },
  timestamps
);

// Round server-side wallet increments in the database to keep balances at cent precision.
for(const operation of ['updateOne','findOneAndUpdate'])walletSchema.pre(operation,function(){
  const update=this.getUpdate();if(!update?.$inc||Object.keys(update).some(k=>!['$inc','$set','$setOnInsert'].includes(k)))return;
  const allowed=new Set(['available_balance','pending_balance','escrow_balance','total_earned','total_withdrawn','total_spent']);
  const values={...(update.$set||{})};
  if(this.getOptions().upsert)for(const[field,value]of Object.entries(update.$setOnInsert||{}))values[field]={$ifNull:['$'+field,value]};
  for(const[field,delta]of Object.entries(update.$inc)){
    if(!allowed.has(field)||typeof delta!=='number'||!Number.isFinite(delta))throw new Error('Invalid wallet increment');
    values[field]={$round:[{$add:[{$ifNull:['$'+field,0]},delta]},2]};
  }
  this.setOptions({updatePipeline:true});this.setUpdate([{$set:values}]);
});

const transactionSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    order_id: String,
    type: {
      type: String,
      enum: ['payment', 'escrow_lock', 'escrow_release', 'commission', 'withdrawal', 'refund', 'deposit', 'fee'],
      required: true,
    },
    amount: { type: Number, required: true },
    fee: { type: Number, default: 0 },
    net_amount: { type: Number, default: 0 },
    balance_after: Number,
    currency: { type: String, default: 'USD' },
    status: {
      type: String,
      enum: ['pending', 'completed', 'failed', 'reversed'],
      default: 'completed',
    },
    description: String,
    reference_id: String,
  },
  timestamps
);

const withdrawalSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    amount: { type: Number, required: true },
    fee: { type: Number, default: 0 },
    net_amount: { type: Number, default: 0 },
    method: {
      type: String,
      enum: ['bank_transfer', 'paypal', 'stripe', 'wise', 'jazzcash', 'easypaisa', 'sadapay', 'nayapay', 'raast', 'manual'],
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'processing', 'completed', 'rejected'],
      default: 'pending',
    },
    account_details: String,
    rejection_reason: String,
    processed_at: Date,
    transaction_id: String,
    provider_ref: String,
    provider_status: String,
    processed_by: String,
    reconciliation_note: String,
  },
  timestamps
);

const reviewSchema = new mongoose.Schema(
  {
    order_id: { type: String, required: true },
    gig_id: { type: String, required: true },
    reviewer_id: { type: String, required: true },
    seller_id: String,
    rating: { type: Number, required: true, min: 1, max: 5 },
    communication_rating: Number,
    quality_rating: Number,
    value_rating: Number,
    comment: String,
    seller_response: String,
    is_public: { type: Boolean, default: true },
    status: { type: String, enum: ['active', 'flagged', 'removed'], default: 'active' },
  },
  timestamps
);

const disputeSchema = new mongoose.Schema(
  {
    order_id: { type: String, required: true },
    opened_by_id: { type: String, required: true },
    against_id: String,
    reason: {
      type: String,
      enum: ['quality', 'delivery', 'communication', 'fraud', 'other'],
      required: true,
    },
    description: { type: String, required: true },
    evidence_urls: [String],
    status: {
      type: String,
      enum: ['open', 'under_review', 'resolved_buyer', 'resolved_seller', 'closed'],
      default: 'open',
    },
    resolution: String,
    admin_notes: String,
    resolved_at: Date,
  },
  timestamps
);

const conversationSchema = new mongoose.Schema(
  {
    pair_key: { type: String, unique: true, sparse: true },
    participant_1_id: { type: String, required: true, index: true },
    participant_2_id: { type: String, required: true, index: true },
    order_id: String,
    last_message: String,
    last_message_at: Date,
    unread_count_1: { type: Number, default: 0 },
    unread_count_2: { type: Number, default: 0 },
    is_archived: { type: Boolean, default: false },
  },
  timestamps
);

const messageSchema = new mongoose.Schema(
  {
    conversation_id: { type: String, required: true, index: true },
    sender_id: { type: String, required: true },
    receiver_id: String,
    content: { type: String, required: true },
    type: { type: String, enum: ['text', 'image', 'file', 'system', 'voice'], default: 'text' },
    file_url: String,
    file_name: String,
    is_read: { type: Boolean, default: false },
    is_deleted: { type: Boolean, default: false },
    order_id: String,
  },
  timestamps
);

const favoriteSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    gig_id: { type: String, required: true, index: true },
  },
  timestamps
);

const notificationSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ['order', 'message', 'payment', 'review', 'system', 'dispute', 'withdrawal', 'gig'],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    link: String,
    is_read: { type: Boolean, default: false },
    metadata: mongoose.Schema.Types.Mixed,
  },
  timestamps
);

const platformSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: String, default: '' },
    category: {
      type: String,
      enum: ['general', 'commission', 'payment', 'email', 'seo', 'appearance'],
      default: 'general',
    },
  },
  timestamps
);

const paymentSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, index: true },
    order_id: String,
    amount: { type: Number, required: true },
    currency: { type: String, default: 'USD' },
    method: { type: String, enum: ['wallet', 'stripe', 'paypal'], default: 'wallet' },
    status: { type: String, enum: ['pending', 'completed', 'failed', 'refunded','refund_pending'], default: 'pending' },
    provider: String,
    provider_ref: String,
    metadata: mongoose.Schema.Types.Mixed,
  },
  timestamps
);

const buyerProfileSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true, unique: true },
    display_name: String,
    company: String,
    country: String,
    total_orders: { type: Number, default: 0 },
    total_spent: { type: Number, default: 0 },
  },
  timestamps
);

const orderMilestoneSchema = new mongoose.Schema(
  {
    order_id: { type: String, required: true, index: true },
    title: String,
    description: String,
    amount: Number,
    status: { type: String, enum: ['pending', 'delivered', 'approved'], default: 'pending' },
    due_date: Date,
  },
  timestamps
);

const supportTicketSchema = new mongoose.Schema(
  {
    user_id: { type: String, required: true },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    status: { type: String, enum: ['open', 'in_progress', 'resolved', 'closed'], default: 'open' },
    priority: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    admin_reply: String,
  },
  timestamps
);

const blogSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    slug: { type: String, unique: true },
    content: String,
    excerpt: String,
    author_id: String,
    category: String,
    image_url: String,
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    seo_title: String,
    seo_description: String,
  },
  timestamps
);

const couponSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true },
    discount_type: { type: String, enum: ['percent', 'fixed'], default: 'percent' },
    discount_value: Number,
    max_uses: Number,
    used_count: { type: Number, default: 0 },
    expires_at: Date,
    is_active: { type: Boolean, default: true },
  },
  timestamps
);

const activityLogSchema = new mongoose.Schema(
  {
    user_id: String,
    action: String,
    entity_type: String,
    entity_id: String,
    ip: String,
    metadata: mongoose.Schema.Types.Mixed,
  },
  timestamps
);

sellerProfileSchema.index({user_id:1},{unique:true});
reviewSchema.index({order_id:1,reviewer_id:1},{unique:true});
userSchema.index({is_owner:1},{unique:true,partialFilterExpression:{is_owner:true}});
// Durable notification emails mirror in-app events; workers deliver only through real configured mail.
notificationSchema.post('save',async function(doc){
 const recipient=await mongoose.model('User').findById(doc.user_id);
 if(!recipient?.emailVerified||recipient.email_notifications===false)return;
 const {queueEmail}=await import('../services/platform-email.service.js');
 await queueEmail({key:'notification:'+doc._id,to:recipient.email,subject:'FreelanceHub: '+doc.title,text:doc.message+'\nSign in to your FreelanceHub account to view the update.'});
});
function notifyChanges(schema,type,recipients,title,link){
 const deliver=async doc=>{for(const userId of [...new Set(await recipients(doc))].filter(Boolean))await mongoose.model('Notification').create({user_id:userId,type,title:title(doc),message:title(doc)+'. Open your account to review the details.',link});};
 schema.pre('save',function(){this.$locals.notifyChange=this.isNew||this.isModified('status');});
 schema.post('save',async function(doc){if(!doc.$locals.notifyChange)return;doc.$locals.notifyChange=false;await deliver(doc);});
 for(const method of ['findOneAndUpdate','updateOne']){
  schema.pre(method,async function(){const u=this.getUpdate();const status=u?.$set?.status??u?.status;if(status===undefined)return;const old=await this.model.findOne(this.getFilter());this.notifyStatusId=old&&old.status!==status?old._id:null;});
  schema.post(method,async function(){if(this.notifyStatusId){const current=await this.model.findById(this.notifyStatusId);if(current)await deliver(current);}});
 }
}
notifyChanges(messageSchema,'message',async d=>{const c=await mongoose.model('Conversation').findById(d.conversation_id);return c?[c.participant_1_id,c.participant_2_id].filter(id=>id!==d.sender_id):[];},()=> 'You received a new message','/inbox');
notifyChanges(orderSchema,'order',async d=>[d.buyer_id,d.seller_id],d=>'Order '+d.order_number+': '+d.status,'/orders');
notifyChanges(withdrawalSchema,'withdrawal',async d=>[d.user_id],d=>'Withdrawal request: '+d.status,'/wallet');
notifyChanges(sellerProfileSchema,'system',async d=>[d.user_id],d=>'Seller application: '+d.status,'/verification');
notifyChanges(transactionSchema,'payment',async d=>['deposit','refund','payment','escrow_release'].includes(d.type)?[d.user_id]:[],d=>'Account transaction: '+d.type+' ('+d.status+')','/wallet');

export const User = mongoose.model('User', userSchema);
const invoiceSchema = new mongoose.Schema({
  conversation_id: { type: String, required: true, index: true },
  seller_id: { type: String, required: true }, buyer_id: { type: String, required: true },
  gig_id: { type: String, required: true }, title: { type: String, required: true }, description: String,
  price: { type: Number, required: true }, service_fee: Number, total_amount: Number,
  commission_amount: Number, seller_earnings: Number, currency: { type: String, default: 'USD' },
  delivery_days: { type: Number, default: 3 },
  status: { type: String, enum: ['offered','accepted','paid','cancelled'], default: 'offered' },
  accepted_at: Date, paid_at: Date, order_id: String,
}, timestamps);
export const Invoice = mongoose.model('Invoice', invoiceSchema);
const paymentAttemptSchema = new mongoose.Schema({
  provider_ref: { type: String, unique: true, sparse: true }, user_id: { type: String, required: true },
  request_key: { type: String, required: true, unique: true },
  kind: { type: String, enum: ['deposit','order'], required: true },
  provider: {type:String,enum:['stripe','paypal'],default:'stripe'},capture_ref:String,
  status: { type: String, enum: ['pending','failed','completed'], default: 'pending' },
  amount: Number, quote: mongoose.Schema.Types.Mixed, order_id: String, invoice_id: String,
}, timestamps);
paymentAttemptSchema.index({invoice_id:1},{unique:true,partialFilterExpression:{invoice_id:{$type:'string'}}});
export const PaymentAttempt = mongoose.model('PaymentAttempt', paymentAttemptSchema);
const operationSchema = new mongoose.Schema({ key: { type: String, unique: true, required: true }, result: mongoose.Schema.Types.Mixed }, timestamps);
export const Operation = mongoose.model('Operation', operationSchema);
export const SellerProfile = mongoose.model('SellerProfile', sellerProfileSchema);
export const Category = mongoose.model('Category', categorySchema);
export const Gig = mongoose.model('Gig', gigSchema);
export const Order = mongoose.model('Order', orderSchema);
export const Wallet = mongoose.model('Wallet', walletSchema);
export const Transaction = mongoose.model('Transaction', transactionSchema);
export const Withdrawal = mongoose.model('Withdrawal', withdrawalSchema);
export const Review = mongoose.model('Review', reviewSchema);
export const Dispute = mongoose.model('Dispute', disputeSchema);
export const Conversation = mongoose.model('Conversation', conversationSchema);
export const Message = mongoose.model('Message', messageSchema);
export const Favorite = mongoose.model('Favorite', favoriteSchema);
export const Notification = mongoose.model('Notification', notificationSchema);
export const PlatformSettings = mongoose.model('PlatformSettings', platformSettingsSchema);
export const Payment = mongoose.model('Payment', paymentSchema);
export const BuyerProfile = mongoose.model('BuyerProfile', buyerProfileSchema);
export const OrderMilestone = mongoose.model('OrderMilestone', orderMilestoneSchema);
export const SupportTicket = mongoose.model('SupportTicket', supportTicketSchema);
export const Blog = mongoose.model('Blog', blogSchema);
export const Coupon = mongoose.model('Coupon', couponSchema);
export const ActivityLog = mongoose.model('ActivityLog', activityLogSchema);

export const entityModels = {
  User,
  SellerProfile,
  BuyerProfile,
  Category,
  Gig,
  Order,
  OrderMilestone,
  Wallet,
  Transaction,
  Payment,
  Withdrawal,
  Review,
  Dispute,
  Conversation,
  Message,
  Favorite,
  Notification,
  PlatformSettings,
  SupportTicket,
  Blog,
  Coupon,
  ActivityLog,
  Invoice,
};

export default entityModels;
