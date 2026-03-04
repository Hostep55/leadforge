const PERSONAL_EMAIL_PROVIDERS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.ca',
  'yahoo.fr',
  'hotmail.com',
  'hotmail.ca',
  'hotmail.fr',
  'outlook.com',
  'outlook.fr',
  'live.com',
  'live.ca',
  'icloud.com',
  'aol.com',
  'protonmail.com',
  'protonmail.ch',
  'mail.com',
  'ymail.com',
  'gmx.com',
  'zoho.com',
  'tutanota.com',
  'fastmail.com',
  'me.com',
];

const INVALID_FACEBOOK_PATHS = [
  // Known invalid short paths
  'p', 'me', 'l', 'pg',
  // Platform pages
  'share', 'sharer', 'dialog', 'login', 'watch', 'events', 'groups', 
  'pages', 'marketplace', 'gaming', 'business', 'ads', 'help', 
  'settings', 'notifications', 'messages', 'friends', 'bookmarks', 'memories',
  // Year paths (broken URLs)
  '2008', '2009', '2010', '2011', '2012',
  // Generic
  'people', 'profile.php'
];

const INVALID_FACEBOOK_PATTERNS = [
  '/tr',
  '/share',
  '/sharer',
  '/dialog',
  '/plugins',
  '/2008',
  '/2009',
  '/2010',
  '/2011',
  '/2012',
  '/people',
  '/profile.php',
];

const INVALID_INSTAGRAM_PATTERNS = [
  'instagram.com/p/',
  'instagram.com/reel/',
  'instagram.com/explore/',
  'instagram.com/accounts/',
  'instagram.com/stories/',
];

const INVALID_SOCIAL_HANDLES = [
  // Website builders
  'wix', 'wixsite', 'squarespace', 'godaddy', 'shopify', 'weebly', 'wordpress', 'webflow',
  // Booking platforms
  'vagaro', 'vagaropro', 'fresha', 'booksy', 'acuity', 'calendly', 'schedulicity',
  // Theme/template companies
  'themefusion', 'avada', 'elegantthemes', 'elegant_themes',
  'themeforest', 'envato', 'templatemonster',
  // Tech platforms
  'enterprise', 'facebook', 'instagram', 'google', 'yelp', 'tripadvisor', 'foursquare',
  'yellowpages', 'pagesjaunes', 'canpages'
];

const INVALID_EMAILS = [
  'info@monsite.fr',
  'info@monsite.com',
  'info@mysite.com',
  'email@example.com',
  'your@email.com',
  'name@domain.com',
  'info@yoursite.com',
  'test@test.com',
  'admin@example.com',
  'contact@monsite.fr',
  'contact@mysite.com',
  'support@vagaro.com',
  'info@vagaro.com',
  'help@vagaro.com',
  'support@fresha.com',
  'info@fresha.com',
  'support@squarespace.com',
  'help@squarespace.com',
  'support@wix.com',
  'info@wix.com',
  'support@godaddy.com',
  'support@shopify.com',
];

const PLATFORM_EMAIL_DOMAINS = [
  'vagaro.com',
  'fresha.com',
  'squarespace.com',
  'wix.com',
  'godaddy.com',
  'shopify.com',
  'booksy.com',
  'acuityscheduling.com',
  'calendly.com',
  'square.site',
  'weebly.com',
];

const WEBSITE_BUILDER_DOMAINS = [
  'wix.com',
  'weebly.com',
  'wordpress.com',
  'squarespace.com',
  'godaddy.com',
  'shopify.com',
  'square.site',
  'vagaro.com',
  'fresha.com',
  'booksy.com',
  'acuityscheduling.com',
];

const SOCIAL_MEDIA_DOMAINS = [
  'instagram.com',
  'facebook.com',
  'twitter.com',
  'x.com',
  'tiktok.com',
  'linkedin.com',
  'youtube.com',
];

export function cleanFacebookUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace('www.', '').replace('m.', '');
    if (host !== 'facebook.com') return null;
    
    // Get pathname and clean it
    const path = parsed.pathname.replace(/^\//, '').replace(/\/+$/, '');
    
    // Empty path is invalid
    if (!path || path === '') {
      console.log('[Contacts] Rejected Facebook URL: empty path');
      return null;
    }
    
    // Check invalid patterns (with leading slash)
    const pathWithSlash = '/' + path;
    if (INVALID_FACEBOOK_PATTERNS.includes(pathWithSlash)) {
      console.log(`[Contacts] Rejected Facebook URL: invalid pattern '${pathWithSlash}'`);
      return null;
    }
    
    // Extract path parts (split by /, remove empty)
    const pathParts = path.split('/').filter(Boolean);
    if (pathParts.length === 0) {
      console.log('[Contacts] Rejected Facebook URL: no path parts');
      return null;
    }
    
    // Get the main identifier (first part)
    const mainIdentifier = pathParts[0];
    
    // EXPLICIT: Check if main identifier is in the known invalid short paths list
    if (INVALID_FACEBOOK_PATHS.includes(mainIdentifier.toLowerCase())) {
      console.log(`[Contacts] Rejected Facebook URL: invalid path '${mainIdentifier}' (known invalid)`);
      return null;
    }
    
    // Check if main identifier is too short (< 3 characters)
    if (mainIdentifier.length < 3) {
      console.log(`[Contacts] Rejected Facebook URL: short path '${mainIdentifier}' (min 3 chars required)`);
      return null;
    }
    
    // Check profile.php without ID parameter
    if (mainIdentifier === 'profile.php' && !parsed.searchParams.get('id')) {
      console.log('[Contacts] Rejected Facebook URL: profile.php without id parameter');
      return null;
    }
    
    // Check for platform handles in the main identifier
    const handleLower = mainIdentifier.toLowerCase();
    if (INVALID_SOCIAL_HANDLES.includes(handleLower)) {
      console.log(`[Contacts] Rejected Facebook URL: platform handle '${mainIdentifier}'`);
      return null;
    }
    
    // Valid Facebook URL
    return url;
  } catch (e) {
    console.log('[Contacts] Rejected Facebook URL: invalid URL format');
    return null;
  }
}

export function cleanEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const lower = email.toLowerCase().trim();
  
  // Check invalid placeholder emails
  if (INVALID_EMAILS.includes(lower)) return null;
  
  // Check for noreply/no-reply patterns
  if (lower.startsWith('noreply@') || lower.startsWith('no-reply@')) return null;
  
  // Check if domain is a platform domain
  const domain = lower.split('@')[1];
  if (domain && PLATFORM_EMAIL_DOMAINS.some(p => domain === p || domain.endsWith('.' + p))) {
    return null;
  }
  
  return email;
}

export function cleanWebsiteUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const lower = url.toLowerCase();
  try {
    const host = new URL(lower).hostname.replace('www.', '');
    if (SOCIAL_MEDIA_DOMAINS.some(d => host === d || host.endsWith('.' + d))) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

export function validateFacebookUrl(url: string | null): string | null {
  return cleanFacebookUrl(url);
}

export function validateInstagramUrl(url: string | null): string | null {
  if (!url) return null;
  
  const normalized = url.toLowerCase().trim();
  
  // Check invalid patterns (posts, reels, etc.)
  for (const pattern of INVALID_INSTAGRAM_PATTERNS) {
    if (normalized.includes(pattern)) {
      return null;
    }
  }
  
  // Check for platform handles
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/^\//, '').replace(/\/$/, '');
    const handle = path.split('/')[0].split('?')[0].toLowerCase();
    if (handle && INVALID_SOCIAL_HANDLES.includes(handle)) {
      return null;
    }
  } catch {
    // Invalid URL, reject it
    return null;
  }
  
  return url;
}

export function validateEmail(email: string | null, websiteUrl: string | null): string | null {
  const cleaned = cleanEmail(email);
  if (!cleaned) return null;
  
  if (websiteUrl) {
    try {
      const websiteDomain = new URL(websiteUrl).hostname.toLowerCase();
      const emailDomain = cleaned.toLowerCase().split('@')[1];
      
      if (emailDomain) {
        for (const builder of WEBSITE_BUILDER_DOMAINS) {
          if (websiteDomain.includes(builder) && emailDomain.includes(builder)) {
            return null;
          }
        }
      }
    } catch {
      // Invalid URL, skip domain check
    }
  }
  
  return cleaned;
}

export function classifyEmailType(email: string | null): "personal" | "domain" | null {
  if (!email) return null;
  
  const domain = email.toLowerCase().trim().split('@')[1];
  if (!domain) return null;
  
  if (PERSONAL_EMAIL_PROVIDERS.includes(domain)) {
    return "personal";
  }
  
  return "domain";
}

export function validateContacts(contacts: {
  email?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  phone?: string | null;
  websiteUrl?: string | null;
}, websiteUrl: string | null) {
  const cleanedWebsite = cleanWebsiteUrl(contacts.websiteUrl || websiteUrl);
  const validatedEmail = validateEmail(contacts.email || null, cleanedWebsite);
  
  return {
    email: validatedEmail,
    emailType: classifyEmailType(validatedEmail),
    instagramUrl: validateInstagramUrl(contacts.instagramUrl || null),
    facebookUrl: cleanFacebookUrl(contacts.facebookUrl || null),
    phone: contacts.phone || null,
    websiteUrl: cleanedWebsite,
  };
}
