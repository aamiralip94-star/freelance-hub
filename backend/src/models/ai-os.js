import mongoose from 'mongoose';

const schema = (fields, options = {}) =>
  new mongoose.Schema(fields, { timestamps: true, ...options });

export const AIConversation = mongoose.model(
  'AIConversation',
  schema({
    user_id: { type: String, required: true, index: true },
    title: { type: String, default: 'New FreelanceHub AI Chat', maxlength: 200 },
    mode: {
      type: String,
      enum: ['master', 'owner_admin', 'buyer', 'seller', 'support', 'website_builder', 'creative_studio', 'messaging'],
      default: 'master',
      index: true,
    },
    language: { type: String, enum: ['auto', 'en', 'ur', 'roman_ur'], default: 'auto' },
    project_context: { type: mongoose.Schema.Types.Mixed, default: {} },
    previous_interaction_id: { type: String, default: null },
    model_used: { type: String, default: null },
    provider_used: { type: String, default: null },
    message_count: { type: Number, default: 0 },
    is_archived: { type: Boolean, default: false },
  })
);

export const AIMessage = mongoose.model(
  'AIMessage',
  schema({
    conversation_id: { type: String, required: true, index: true },
    user_id: { type: String, required: true, index: true },
    role: { type: String, enum: ['user', 'assistant', 'tool', 'system'], required: true },
    content: { type: String, required: true, maxlength: 100000 },
    attachments: [
      {
        kind: { type: String, enum: ['image', 'document', 'pdf', 'audio', 'video', 'file'] },
        name: String,
        file_url: String,
        mime_type: String,
        size_bytes: Number,
      },
    ],
    tool_calls: [
      {
        tool: String,
        args: mongoose.Schema.Types.Mixed,
        result_summary: String,
        status: { type: String, enum: ['ok', 'denied', 'error', 'proposed'] },
      },
    ],
    generated_files: [
      {
        name: String,
        file_url: String,
        mime_type: String,
        size_bytes: Number,
      },
    ],
    provider: String,
    model: String,
    tokens_in: { type: Number, default: 0 },
    tokens_out: { type: Number, default: 0 },
    cost_cents: { type: Number, default: 0 },
    meta: mongoose.Schema.Types.Mixed,
  })
);

const memorySchema = schema({
  user_id: { type: String, required: true, index: true },
  key: { type: String, required: true, maxlength: 100 },
  value: { type: String, required: true, maxlength: 2000 },
  category: {
    type: String,
    enum: ['preference', 'business', 'style', 'language', 'project'],
    default: 'preference',
  },
  source: { type: String, enum: ['user', 'assistant'], default: 'user' },
  enabled: { type: Boolean, default: true },
});
memorySchema.index({ user_id: 1, key: 1 }, { unique: true });
export const AIMemory = mongoose.model('AIMemory', memorySchema);

export const AIProjectBrief = mongoose.model(
  'AIProjectBrief',
  schema({
    buyer_id: { type: String, required: true, index: true },
    title: { type: String, required: true, maxlength: 180 },
    description: { type: String, required: true, maxlength: 8000 },
    category_id: { type: String, default: 'programming-tech' },
    budget_min: { type: Number, default: 0, min: 0 },
    budget_max: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'USD' },
    deadline_days: { type: Number, default: 7, min: 1, max: 365 },
    skills: [String],
    deliverables: [String],
    reference_urls: [String],
    requirements: String,
    status: {
      type: String,
      enum: ['draft', 'published', 'matched', 'closed'],
      default: 'draft',
    },
    published_at: Date,
  })
);

export const AIWebsiteProject = mongoose.model(
  'AIWebsiteProject',
  schema({
    user_id: { type: String, required: true, index: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, maxlength: 120 },
    business_type: { type: String, default: 'Creative Studio', maxlength: 120 },
    theme: { type: String, default: 'studio', enum: ['studio', 'dark_purple', 'minimal', 'classic', 'ocean', 'emerald'] },
    palette: {
      primary: { type: String, default: '#059669' },
      secondary: { type: String, default: '#0f172a' },
      background: { type: String, default: '#ffffff' },
      surface: { type: String, default: '#f8fafc' },
      text: { type: String, default: '#0f172a' },
    },
    fonts: {
      heading: { type: String, default: 'Inter' },
      body: { type: String, default: 'Inter' },
    },
    pages: [
      {
        id: String,
        name: String,
        slug: String,
        sections: [
          {
            id: String,
            type: {
              type: String,
              enum: ['hero', 'about', 'services', 'portfolio', 'pricing', 'faq', 'contact', 'testimonials', 'cta', 'footer', 'media'],
            },
            heading: String,
            subheading: String,
            body: String,
            button_text: String,
            button_link: String,
            image_url: String,
            video_url: String,
            items: [mongoose.Schema.Types.Mixed],
          },
        ],
      },
    ],
    gig_ids: [String],
    custom_domain: { type: String, default: '' },
    hosting_plan: { type: String, default: 'freelancehub_hosted' },
    hosting_limits: {
      max_pages: { type: Number, default: 10 },
      max_assets_mb: { type: Number, default: 250 },
    },
    seo: {
      title: String,
      description: String,
    },
    history: [mongoose.Schema.Types.Mixed],
    analytics: {
      views: { type: Number, default: 0 },
      clicks: { type: Number, default: 0 },
      inquiries: { type: Number, default: 0 },
    },
    status: { type: String, enum: ['draft', 'published', 'suspended'], default: 'draft' },
    published_at: Date,
  })
);

export const AIGeneratedAsset = mongoose.model(
  'AIGeneratedAsset',
  schema({
    user_id: { type: String, required: true, index: true },
    request_key: { type: String, unique: true, sparse: true },
    kind: {
      type: String,
      enum: ['image', 'video', 'code', 'document', 'design', 'website', 'audio'],
      required: true,
      index: true,
    },
    provider: { type: String, default: 'unconfigured' },
    model: { type: String, default: '' },
    prompt: { type: String, required: true, maxlength: 8000 },
    negative_prompt: String,
    status: {
      type: String,
      enum: ['pending', 'processing', 'completed', 'failed', 'reconciliation_required'],
      default: 'pending',
      index: true,
    },
    file_url: String,
    mime_type: String,
    size_bytes: { type: Number, default: 0 },
    provider_job_id: String,
    cost_cents: { type: Number, default: 0 },
    error: String,
    disclosure: { type: String, default: 'AI-generated sample — not verified client work' },
    linked_gig_id: String,
    metadata: mongoose.Schema.Types.Mixed,
  })
);

export const AIApprovalRequest = mongoose.model(
  'AIApprovalRequest',
  schema({
    requested_by: { type: String, required: true, index: true },
    action_type: {
      type: String,
      enum: [
        'announcement_draft',
        'support_reply',
        'listing_moderation',
        'seller_approval_recommendation',
        'account_restriction_recommendation',
        'refund_recommendation',
        'payout_review_recommendation',
        'category_change',
        'config_change',
        'marketing_draft',
        'code_repair_patch',
      ],
      required: true,
    },
    title: { type: String, required: true, maxlength: 200 },
    summary: { type: String, required: true, maxlength: 5000 },
    target_type: String,
    target_id: String,
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    sensitive: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'executed', 'failed'],
      default: 'pending',
      index: true,
    },
    reviewed_by: String,
    review_note: String,
    reviewed_at: Date,
    executed_at: Date,
    execution_result: mongoose.Schema.Types.Mixed,
  })
);

export const AIProviderConfig = mongoose.model(
  'AIProviderConfig',
  schema({
    key: { type: String, unique: true, default: 'global' },
    active_text_provider: { type: String, enum: ['gemini', 'openai', 'anthropic', 'ollama'], default: 'gemini' },
    active_image_provider: { type: String, enum: ['openai', 'gemini'], default: 'openai' },
    active_video_provider: { type: String, enum: ['gemini', 'runway', 'none'], default: 'gemini' },
    active_speech_provider: { type: String, enum: ['gemini', 'openai', 'browser'], default: 'browser' },
    text_model: { type: String, default: 'gemini-helium' },
    reasoning_model: { type: String, default: 'gemini-helium' },
    image_model: { type: String, default: '' },
    video_model: { type: String, default: '' },
    fallback_enabled: { type: Boolean, default: true },
    pricing_mode: { type: String, enum: ['free', 'paid'], default: 'free' },
    text_credit_cents: { type: Number, default: 10, min: 0, max: 10000 },
    image_credit_cents: { type: Number, default: 100, min: 0, max: 20000 },
    video_credit_cents: { type: Number, default: 500, min: 0, max: 50000 },
    website_credit_cents: { type: Number, default: 50, min: 0, max: 20000 },
    daily_text_quota: { type: Number, default: 100, min: 1, max: 10000 },
    daily_image_quota: { type: Number, default: 20, min: 1, max: 1000 },
    daily_video_quota: { type: Number, default: 5, min: 0, max: 200 },
    rate_limit_per_min: { type: Number, default: 20, min: 1, max: 300 },
    features: {
      master_assistant: { type: Boolean, default: true },
      owner_admin_ai: { type: Boolean, default: true },
      scam_guardian: { type: Boolean, default: true },
      buyer_assistant: { type: Boolean, default: true },
      seller_assistant: { type: Boolean, default: true },
      website_builder: { type: Boolean, default: true },
      creative_studio: { type: Boolean, default: true },
      messaging_assistant: { type: Boolean, default: true },
      support_assistant: { type: Boolean, default: true },
      bi_reports: { type: Boolean, default: true },
      health_monitor: { type: Boolean, default: true },
    },
    seller_ai_access: { type: Boolean, default: true },
    buyer_ai_access: { type: Boolean, default: true },
    updated_by: String,
  })
);

const auditLogSchema = schema({
  seq: { type: Number, index: true },
  actor_id: { type: String, required: true, index: true },
  actor_role: String,
  action: { type: String, required: true, index: true },
  module: { type: String, required: true },
  target_type: String,
  target_id: String,
  summary: String,
  metadata: mongoose.Schema.Types.Mixed,
  prev_hash: { type: String, default: 'GENESIS' },
  entry_hash: { type: String, required: true },
});
// Prevent accidental mutation or deletion of immutable AI audit entries via standard Mongoose hooks
for (const op of ['updateOne', 'findOneAndUpdate', 'deleteOne', 'findOneAndDelete', 'deleteMany']) {
  auditLogSchema.pre(op, function () {
    throw new Error('AIAuditLog entries are immutable');
  });
}
export const AIAuditLog = mongoose.model('AIAuditLog', auditLogSchema);

export const AIErrorEvent = mongoose.model(
  'AIErrorEvent',
  schema({
    source: { type: String, enum: ['backend', 'frontend', 'api', 'payment', 'auth', 'upload', 'socket', 'email', 'ai', 'database'], required: true, index: true },
    severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
    method: String,
    path: String,
    status_code: Number,
    message: { type: String, required: true, maxlength: 2000 },
    user_id: String,
    metadata: mongoose.Schema.Types.Mixed,
    resolved: { type: Boolean, default: false },
  })
);

export const AIUsageRecord = mongoose.model(
  'AIUsageRecord',
  schema({
    user_id: { type: String, required: true, index: true },
    provider: { type: String, required: true },
    model: { type: String, default: '' },
    task: { type: String, required: true, index: true },
    status: { type: String, enum: ['success', 'failed'], default: 'success' },
    tokens_in: { type: Number, default: 0 },
    tokens_out: { type: Number, default: 0 },
    cost_cents: { type: Number, default: 0 },
    duration_ms: { type: Number, default: 0 },
    day_key: { type: String, index: true },
  })
);

const adAccountSchema = schema({
  user_id: { type: String, required: true, index: true },
  owner_type: { type: String, enum: ['seller', 'owner'], required: true, default: 'seller' },
  platform: { type: String, enum: ['meta', 'tiktok', 'google'], required: true },
  label: { type: String, required: true, maxlength: 120 },
  account_id: { type: String, required: true, maxlength: 100 },
  currency: { type: String, default: 'USD', maxlength: 10 },
  status: { type: String, enum: ['saved', 'verified', 'disabled'], default: 'saved' },
  notes: { type: String, default: '', maxlength: 500 },
});
adAccountSchema.index({ user_id: 1, platform: 1, account_id: 1 }, { unique: true });
export const AdAccount = mongoose.model('AdAccount', adAccountSchema);

export const aiOsModels = {
  AIConversation,
  AIMessage,
  AIMemory,
  AIProjectBrief,
  AIWebsiteProject,
  AIGeneratedAsset,
  AIApprovalRequest,
  AIProviderConfig,
  AIAuditLog,
  AIErrorEvent,
  AIUsageRecord,
  AdAccount,
};

export default aiOsModels;
