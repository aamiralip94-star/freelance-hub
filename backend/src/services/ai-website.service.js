import { randomUUID } from 'node:crypto';
import { AIWebsiteProject } from '../models/ai-os.js';
import { Gig, SellerProfile } from '../models/index.js';
import { ApiError } from '../utils/apiError.js';
import { isAdmin } from '../utils/security.js';
import { generateAIText, getProviderStatuses } from './ai-providers.service.js';
import { localBrainWebsiteEdit } from './ai-local-brain.service.js';
import { logAIAudit, checkAIQuota } from './ai-audit.service.js';

const optText = (v, max = 5000) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

const THEMES = {
  studio: { primary: '#059669', secondary: '#0f172a', background: '#ffffff', surface: '#f8fafc', text: '#0f172a' },
  dark_purple: { primary: '#8b5cf6', secondary: '#1e1b4b', background: '#0f0a1e', surface: '#1e1635', text: '#f8fafc' },
  minimal: { primary: '#18181b', secondary: '#52525b', background: '#ffffff', surface: '#fafafa', text: '#09090b' },
  classic: { primary: '#1d4ed8', secondary: '#1e293b', background: '#f8fafc', surface: '#ffffff', text: '#0f172a' },
  ocean: { primary: '#0284c7', secondary: '#0c4a6e', background: '#f0f9ff', surface: '#ffffff', text: '#0c4a6e' },
  emerald: { primary: '#10b981', secondary: '#064e3b', background: '#ecfdf5', surface: '#ffffff', text: '#064e3b' },
};

const ALLOWED_SECTION_TYPES = ['hero', 'about', 'services', 'portfolio', 'pricing', 'faq', 'contact', 'testimonials', 'cta', 'footer', 'media'];
const SAFE_COLOR = (c, fallback) => (/^#[0-9a-fA-F]{3,8}$/.test(String(c || '')) ? String(c) : fallback);
const SAFE_URL = (u) => {
  const s = String(u || '').trim();
  if (!s) return '';
  if (s.startsWith('/') || s.startsWith('#')) return s.slice(0, 500);
  try {
    const parsed = new URL(s);
    if (['https:', 'http:'].includes(parsed.protocol)) return parsed.toString().slice(0, 500);
  } catch {
    return '';
  }
  return '';
};

const slugify = (s) =>
  String(s || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || `site-${randomUUID().slice(0, 6)}`;

function sanitizeSections(sections) {
  if (!Array.isArray(sections)) return [];
  return sections.slice(0, 20).map((sec) => ({
    id: optText(sec.id || randomUUID().slice(0, 8), 40) || randomUUID().slice(0, 8),
    type: ALLOWED_SECTION_TYPES.includes(sec.type) ? sec.type : 'about',
    heading: optText(sec.heading, 180),
    subheading: optText(sec.subheading, 300),
    body: optText(sec.body, 5000),
    button_text: optText(sec.button_text, 60),
    button_link: SAFE_URL(sec.button_link),
    image_url: SAFE_URL(sec.image_url),
    video_url: SAFE_URL(sec.video_url),
    items: Array.isArray(sec.items)
      ? sec.items.slice(0, 20).map((item) => {
          if (!item || typeof item !== 'object') return { title: optText(String(item || ''), 120) };
          return {
            title: optText(item.title, 120),
            subtitle: optText(item.subtitle, 160),
            description: optText(item.description, 800),
            price: item.price !== undefined && Number.isFinite(Number(item.price)) ? Number(item.price) : undefined,
            image_url: SAFE_URL(item.image_url),
            link: SAFE_URL(item.link),
          };
        })
      : [],
  }));
}

function sanitizePages(pages) {
  if (!Array.isArray(pages)) return [];
  return pages.slice(0, 10).map((p) => ({
    id: optText(p.id || randomUUID().slice(0, 8), 40) || randomUUID().slice(0, 8),
    name: optText(p.name || 'Page', 60) || 'Page',
    slug: slugify(p.slug || p.name || 'home'),
    sections: sanitizeSections(p.sections),
  }));
}

function defaultHomeSections(title, businessType) {
  return [
    {
      id: 'sec-hero',
      type: 'hero',
      heading: title,
      subheading: `${businessType} — Built on FreelanceHub`,
      body: 'Introduce your craft, process, and services honestly. Click any section to edit text, images, colors, or ask AI to refine it.',
      button_text: 'Browse Services',
      button_link: '#services',
      image_url: '',
      items: [],
    },
    {
      id: 'sec-about',
      type: 'about',
      heading: 'About',
      subheading: 'Experience & approach',
      body: 'Share your real background, tools, turnaround expectations, and how buyers can work with you.',
      items: [],
    },
    {
      id: 'sec-services',
      type: 'services',
      heading: 'Services',
      subheading: 'Order securely with FreelanceHub escrow protection',
      body: '',
      items: [
        { title: 'Starter Package', description: 'Describe your entry-level deliverable honestly.', price: 50 },
        { title: 'Professional Package', description: 'Describe your standard deliverable and revisions.', price: 150 },
      ],
    },
    {
      id: 'sec-faq',
      type: 'faq',
      heading: 'FAQ',
      subheading: 'Common buyer questions',
      items: [
        { title: 'How do payments work?', description: 'All orders are protected by FreelanceHub escrow until delivery is approved.' },
      ],
    },
    {
      id: 'sec-contact',
      type: 'contact',
      heading: 'Start a Project',
      subheading: 'Message securely on FreelanceHub',
      body: 'Keep all communication and payments inside FreelanceHub for escrow and support protection.',
      button_text: 'Contact on FreelanceHub',
      button_link: '/inbox',
      items: [],
    },
  ];
}

export async function listMyWebsites(user) {
  return AIWebsiteProject.find({ user_id: String(user.id) }).sort({ updatedAt: -1 }).limit(20).lean();
}

export async function getMyWebsite(user, id) {
  const site = await AIWebsiteProject.findById(id).lean();
  if (!site) throw new ApiError('Website project not found', 404);
  if (site.user_id !== String(user.id) && !isAdmin(user)) {
    throw new ApiError('Access denied: this website belongs to another seller', 403);
  }
  return site;
}

export async function getPublicWebsite(slug) {
  const site = await AIWebsiteProject.findOne({ slug: String(slug).toLowerCase(), status: 'published' }).lean();
  if (!site) throw new ApiError('Published website not found', 404);
  await AIWebsiteProject.updateOne({ _id: site._id }, { $inc: { 'analytics.views': 1 } });
  const seller = await SellerProfile.findOne({ user_id: site.user_id }).select('display_name avatar_url rating_average total_reviews is_verified level').lean();
  const gigs = site.gig_ids?.length
    ? await Gig.find({ _id: { $in: site.gig_ids }, seller_id: site.user_id, status: { $in: ['published', 'featured'] } })
        .select('title images packages rating_average total_reviews')
        .lean()
    : await Gig.find({ seller_id: site.user_id, status: { $in: ['published', 'featured'] } })
        .sort({ total_orders: -1 })
        .limit(6)
        .select('title images packages rating_average total_reviews')
        .lean();
  return {
    site: {
      id: String(site._id),
      slug: site.slug,
      title: site.title,
      business_type: site.business_type,
      theme: site.theme,
      palette: site.palette,
      fonts: site.fonts,
      pages: site.pages,
      seo: site.seo,
      custom_domain: site.custom_domain,
      analytics: site.analytics,
      published_at: site.published_at,
    },
    seller,
    gigs: gigs.map((g) => ({
      id: String(g._id),
      title: g.title,
      image: g.images?.[0] || '',
      starting_price: g.packages?.basic?.price || 0,
      rating: g.rating_average || 0,
    })),
  };
}

export async function createWebsite(user, payload = {}) {
  const count = await AIWebsiteProject.countDocuments({ user_id: String(user.id) });
  if (count >= 10 && !isAdmin(user)) throw new ApiError('Maximum 10 website projects per seller', 400);

  const title = optText(payload.title || 'My FreelanceHub Studio').slice(0, 120);
  const businessType = optText(payload.business_type || 'Freelance Studio').slice(0, 120);
  const theme = THEMES[payload.theme] ? payload.theme : 'studio';
  let baseSlug = slugify(payload.slug || title);
  const exists = await AIWebsiteProject.exists({ slug: baseSlug });
  if (exists) baseSlug = `${baseSlug}-${randomUUID().slice(0, 4)}`;

  const pages = Array.isArray(payload.pages) && payload.pages.length
    ? sanitizePages(payload.pages)
    : [{ id: 'home', name: 'Home', slug: 'home', sections: defaultHomeSections(title, businessType) }];

  const site = await AIWebsiteProject.create({
    user_id: String(user.id),
    slug: baseSlug,
    title,
    business_type: businessType,
    theme,
    palette: { ...THEMES[theme], ...(payload.palette ? {
      primary: SAFE_COLOR(payload.palette.primary, THEMES[theme].primary),
      secondary: SAFE_COLOR(payload.palette.secondary, THEMES[theme].secondary),
      background: SAFE_COLOR(payload.palette.background, THEMES[theme].background),
      surface: SAFE_COLOR(payload.palette.surface, THEMES[theme].surface),
      text: SAFE_COLOR(payload.palette.text, THEMES[theme].text),
    } : {}) },
    fonts: {
      heading: optText(payload.fonts?.heading || 'Inter').slice(0, 60),
      body: optText(payload.fonts?.body || 'Inter').slice(0, 60),
    },
    pages,
    gig_ids: Array.isArray(payload.gig_ids) ? payload.gig_ids.slice(0, 12).map(String) : [],
    seo: {
      title: optText(payload.seo?.title || title).slice(0, 120),
      description: optText(payload.seo?.description || `${title} — ${businessType} on FreelanceHub`).slice(0, 300),
    },
    status: 'draft',
  });
  await logAIAudit({ actor: user, action: 'website_created', module: 'website_builder', target_type: 'AIWebsiteProject', target_id: site._id, summary: `Created website ${site.slug}` });
  return site.toObject();
}

export async function updateWebsite(user, id, payload = {}) {
  const site = await AIWebsiteProject.findById(id);
  if (!site) throw new ApiError('Website project not found', 404);
  if (site.user_id !== String(user.id) && !isAdmin(user)) {
    throw new ApiError('Access denied: cannot modify another seller website', 403);
  }

  // Push snapshot to undo history (keep latest 10)
  const snapshot = {
    saved_at: new Date().toISOString(),
    title: site.title,
    theme: site.theme,
    palette: site.palette,
    fonts: site.fonts,
    pages: site.pages,
    seo: site.seo,
  };
  site.history = [...(site.history || []).slice(-9), snapshot];

  if (payload.title !== undefined) site.title = optText(payload.title).slice(0, 120);
  if (payload.business_type !== undefined) site.business_type = optText(payload.business_type).slice(0, 120);
  if (payload.theme && THEMES[payload.theme]) {
    site.theme = payload.theme;
    if (!payload.palette) site.palette = { ...THEMES[payload.theme] };
  }
  if (payload.palette && typeof payload.palette === 'object') {
    const base = THEMES[site.theme] || THEMES.studio;
    site.palette = {
      primary: SAFE_COLOR(payload.palette.primary, site.palette?.primary || base.primary),
      secondary: SAFE_COLOR(payload.palette.secondary, site.palette?.secondary || base.secondary),
      background: SAFE_COLOR(payload.palette.background, site.palette?.background || base.background),
      surface: SAFE_COLOR(payload.palette.surface, site.palette?.surface || base.surface),
      text: SAFE_COLOR(payload.palette.text, site.palette?.text || base.text),
    };
  }
  if (payload.fonts && typeof payload.fonts === 'object') {
    site.fonts = {
      heading: optText(payload.fonts.heading || site.fonts?.heading || 'Inter').slice(0, 60),
      body: optText(payload.fonts.body || site.fonts?.body || 'Inter').slice(0, 60),
    };
  }
  if (payload.pages !== undefined) site.pages = sanitizePages(payload.pages);
  if (payload.gig_ids !== undefined && Array.isArray(payload.gig_ids)) {
    site.gig_ids = payload.gig_ids.slice(0, 12).map(String);
  }
  if (payload.custom_domain !== undefined) {
    const dom = String(payload.custom_domain || '').trim().toLowerCase();
    site.custom_domain = /^[a-z0-9][a-z0-9.-]{1,120}\.[a-z]{2,}$/.test(dom) ? dom : '';
  }
  if (payload.seo && typeof payload.seo === 'object') {
    site.seo = {
      title: optText(payload.seo.title || site.seo?.title || site.title).slice(0, 120),
      description: optText(payload.seo.description || site.seo?.description || '').slice(0, 300),
    };
  }

  await site.save();
  return site.toObject();
}

export async function undoWebsite(user, id) {
  const site = await AIWebsiteProject.findById(id);
  if (!site) throw new ApiError('Website project not found', 404);
  if (site.user_id !== String(user.id) && !isAdmin(user)) throw new ApiError('Access denied', 403);
  if (!site.history?.length) throw new ApiError('Nothing to undo yet', 400);
  const prev = site.history.pop();
  site.title = prev.title;
  site.theme = prev.theme;
  site.palette = prev.palette;
  site.fonts = prev.fonts;
  site.pages = prev.pages;
  site.seo = prev.seo;
  await site.save();
  return site.toObject();
}

export async function publishWebsite(user, id, publish = true) {
  const site = await AIWebsiteProject.findById(id);
  if (!site) throw new ApiError('Website project not found', 404);
  if (site.user_id !== String(user.id) && !isAdmin(user)) throw new ApiError('Access denied', 403);
  site.status = publish ? 'published' : 'draft';
  if (publish) site.published_at = new Date();
  await site.save();
  await logAIAudit({
    actor: user,
    action: publish ? 'website_published' : 'website_unpublished',
    module: 'website_builder',
    target_type: 'AIWebsiteProject',
    target_id: site._id,
    summary: `${publish ? 'Published' : 'Unpublished'} website /sites/${site.slug}`,
  });
  return site.toObject();
}

export async function aiEditWebsite(user, id, instruction) {
  const site = await AIWebsiteProject.findById(id);
  if (!site) throw new ApiError('Website project not found', 404);
  if (site.user_id !== String(user.id) && !isAdmin(user)) throw new ApiError('Access denied', 403);
  const cleanInstruction = optText(instruction).slice(0, 2000);
  if (!cleanInstruction) throw new ApiError('Enter an editing instruction for the AI Website Builder', 400);
  const statuses = await getProviderStatuses();
  let nextSpec = null;
  let providerUsed = 'freelancehub-local-ai';
  let modelUsed = 'built-in-v1';

  if (statuses.text_ready) {
    await checkAIQuota(user, 'text');
    const sectionSchema = {
      type: 'object',
      properties: {
        theme: { type: 'string', enum: Object.keys(THEMES) },
        title: { type: 'string' },
        seo_description: { type: 'string' },
        sections: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              type: { type: 'string', enum: ALLOWED_SECTION_TYPES },
              heading: { type: 'string' },
              subheading: { type: 'string' },
              body: { type: 'string' },
              button_text: { type: 'string' },
              button_link: { type: 'string' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    description: { type: 'string' },
                  },
                  required: ['title', 'description'],
                  additionalProperties: false,
                },
              },
            },
            required: ['id', 'type', 'heading', 'subheading', 'body', 'button_text', 'button_link', 'items'],
            additionalProperties: false,
          },
        },
      },
      required: ['theme', 'title', 'seo_description', 'sections'],
      additionalProperties: false,
    };
    try {
      const out = await generateAIText({
        userId: user.id,
        task: 'website',
        prompt: `Edit this FreelanceHub seller website JSON according to the instruction. Never fabricate client testimonials, verified awards, or fake portfolio projects. Only use safe relative paths or https URLs.
Current website: ${JSON.stringify({ title: site.title, theme: site.theme, business_type: site.business_type, sections: site.pages?.[0]?.sections || [] }).slice(0, 20000)}
Instruction: ${cleanInstruction}`,
        systemInstruction: 'You are the FreelanceHub Website Studio AI. Output strictly safe structured JSON matching the schema. Never include HTML tags, script tags, or invented credentials.',
        jsonSchema: sectionSchema,
      });
      nextSpec = out.json;
      providerUsed = out.provider;
      modelUsed = out.model;
    } catch {
      nextSpec = localBrainWebsiteEdit(site, cleanInstruction);
    }
  } else {
    nextSpec = localBrainWebsiteEdit(site, cleanInstruction);
  }

  const edited = await updateWebsite(user, id, {
    title: nextSpec.title || site.title,
    theme: THEMES[nextSpec.theme] ? nextSpec.theme : site.theme,
    seo: { title: nextSpec.title || site.title, description: nextSpec.seo_description || site.seo?.description || '' },
    pages: [
      {
        id: site.pages?.[0]?.id || 'home',
        name: site.pages?.[0]?.name || 'Home',
        slug: 'home',
        sections: sanitizeSections(nextSpec.sections),
      },
      ...(site.pages?.slice(1) || []),
    ],
  });
  await logAIAudit({ actor: user, action: 'website_ai_edited', module: 'website_builder', target_type: 'AIWebsiteProject', target_id: site._id, summary: `AI edit via ${providerUsed}: ${cleanInstruction.slice(0, 100)}` });
  return { site: edited, provider: providerUsed, model: modelUsed };
}

export async function deleteWebsite(user, id) {
  const site = await AIWebsiteProject.findById(id);
  if (!site) throw new ApiError('Website project not found', 404);
  if (site.user_id !== String(user.id) && !isAdmin(user)) throw new ApiError('Access denied', 403);
  await AIWebsiteProject.deleteOne({ _id: site._id });
  await logAIAudit({ actor: user, action: 'website_deleted', module: 'website_builder', target_type: 'AIWebsiteProject', target_id: id, summary: `Deleted website ${site.slug}` });
  return { deleted: true };
}
