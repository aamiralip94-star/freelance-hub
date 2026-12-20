const CATEGORY_KEYWORDS = {
  'graphics-design': ['logo', 'design', 'graphic', 'illustration', 'brand'],
  'programming-tech': ['website', 'app', 'code', 'developer', 'software', 'api'],
  'digital-marketing': ['seo', 'marketing', 'social media', 'ads', 'traffic'],
  'writing-translation': ['write', 'content', 'article', 'translate', 'copy'],
  'video-animation': ['video', 'animation', 'edit', 'motion', 'youtube'],
  'music-audio': ['music', 'audio', 'voice', 'podcast', 'sound'],
  'business': ['business', 'consult', 'plan', 'strategy', 'finance'],
  'ai-services': ['ai', 'machine learning', 'chatbot', 'automation'],
};

const SPAM_WORDS = ['casino', 'viagra', 'lottery', 'get rich quick', 'click here now'];

export const generateGigTitle = (topic) => {
  const clean = (topic || 'professional service').trim();
  return `I will ${clean.toLowerCase().startsWith('i will') ? clean.slice(6).trim() : clean} with fast delivery`;
};

export const generateGigDescription = (title, skills = []) => {
  const skillText = skills.length ? ` specializing in ${skills.slice(0, 3).join(', ')}` : '';
  return `Looking for high-quality ${title}? You're in the right place${skillText}.

What you get:
• Professional work tailored to your needs
• Clear communication throughout the project
• On-time delivery with revisions included
• 100% satisfaction guarantee

Contact me before ordering to discuss your requirements. Let's bring your vision to life!`;
};

export const generateSeoKeywords = (title, tags = []) => {
  const words = title.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
  return [...new Set([...words, ...tags])].slice(0, 10);
};

export const generateFaq = (title) => [
  {
    question: 'What do I need to provide to get started?',
    answer: 'Please share your requirements, brand guidelines, and any reference materials before I begin work.',
  },
  {
    question: 'Do you offer revisions?',
    answer: 'Yes! Revisions are included in your package. Additional revisions can be purchased if needed.',
  },
  {
    question: 'What is your typical delivery time?',
    answer: `Delivery time depends on your selected package. Standard delivery for "${title}" is within the timeframe shown on the gig page.`,
  },
];

export const detectCategory = (text) => {
  const lower = (text || '').toLowerCase();
  for (const [slug, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((k) => lower.includes(k))) return slug;
  }
  return 'programming-tech';
};

export const detectSpam = (text) => {
  const lower = (text || '').toLowerCase();
  return SPAM_WORDS.some((w) => lower.includes(w));
};

export const suggestMessage = (context) => {
  const suggestions = {
    order: 'Hi! I have reviewed your requirements and will start working on your order shortly.',
    delivery: 'Your order has been delivered. Please review and let me know if you need any changes.',
    revision: 'Thank you for the feedback. I will make the requested revisions and deliver shortly.',
    default: 'Hello! How can I help you with your project today?',
  };
  return suggestions[context] || suggestions.default;
};

export const moderateReview = (comment) => {
  if (detectSpam(comment)) return { approved: false, reason: 'Potential spam detected' };
  if ((comment || '').length < 5) return { approved: false, reason: 'Review too short' };
  return { approved: true };
};

export const supportReplySuggestion = (ticketSubject) =>
  `Thank you for contacting FreelanceHub support regarding "${ticketSubject}". We are reviewing your request and will respond within 24 hours.`;

export const buyerRequestSuggestions = (category) => {
  const suggestions = {
    'graphics-design': 'I need a modern logo design for my startup',
    'programming-tech': 'I need a responsive website built with React',
    'digital-marketing': 'I need SEO optimization for my e-commerce store',
    default: 'I need a professional freelancer for my project',
  };
  return suggestions[category] || suggestions.default;
};
