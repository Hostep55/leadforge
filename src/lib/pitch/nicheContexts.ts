export interface NicheContext {
  nichePlural: string;
  nicheClients: string;
  nicheAction: string;
  nicheKeyword: string;
  nicheOfferings: string;
  
  // Legacy fields (kept for backward compatibility)
  businessType: string;
  clientWord: string;
  competitorPhrase: string;
  actionPhrase: string;
  servicesPhrase: string;
  introPhrase: string;
}

// Core niche contexts - only the most common types
const CORE_NICHE_CONTEXTS: Record<string, NicheContext> = {
  // Beauty & Wellness
  barber_shop: {
    nichePlural: 'hair salons',
    nicheClients: 'clients',
    nicheAction: 'book online',
    nicheKeyword: 'barber',
    nicheOfferings: 'cuts, styling and treatments',
    businessType: 'barber shop',
    clientWord: 'clients',
    competitorPhrase: 'another barber',
    actionPhrase: 'book online',
    servicesPhrase: 'your services and rates',
    introPhrase: 'hair salons',
  },
  spa: {
    nichePlural: 'spas',
    nicheClients: 'clients',
    nicheAction: 'book a treatment',
    nicheKeyword: 'spa',
    nicheOfferings: 'treatments, massages and packages',
    businessType: 'spa',
    clientWord: 'clients',
    competitorPhrase: 'another spa',
    actionPhrase: 'book a treatment',
    servicesPhrase: 'your treatments and packages',
    introPhrase: 'spas',
  },
  // Health
  dentist: {
    nichePlural: 'dental clinics',
    nicheClients: 'patients',
    nicheAction: 'book an appointment',
    nicheKeyword: 'dentist',
    nicheOfferings: 'dental care',
    businessType: 'dental clinic',
    clientWord: 'patients',
    competitorPhrase: 'another clinic',
    actionPhrase: 'book an appointment',
    servicesPhrase: 'your services',
    introPhrase: 'dental clinics',
  },
  // Fitness
  gym: {
    nichePlural: 'fitness centers',
    nicheClients: 'members',
    nicheAction: 'sign up online',
    nicheKeyword: 'gym',
    nicheOfferings: 'classes and memberships',
    businessType: 'fitness center',
    clientWord: 'members',
    competitorPhrase: 'another gym',
    actionPhrase: 'sign up online',
    servicesPhrase: 'your classes and memberships',
    introPhrase: 'fitness centers',
  },
  // Services
  plumber: {
    nichePlural: 'plumbers',
    nicheClients: 'clients',
    nicheAction: 'request a quote',
    nicheKeyword: 'plumber',
    nicheOfferings: 'repairs and installations',
    businessType: 'plumber',
    clientWord: 'clients',
    competitorPhrase: 'another plumber',
    actionPhrase: 'request a quote',
    servicesPhrase: 'your services',
    introPhrase: 'plumbers',
  },
  car_repair: {
    nichePlural: 'auto repair shops',
    nicheClients: 'clients',
    nicheAction: 'book an appointment',
    nicheKeyword: 'auto repair',
    nicheOfferings: 'repairs and maintenance',
    businessType: 'auto shop',
    clientWord: 'clients',
    competitorPhrase: 'another shop',
    actionPhrase: 'book an appointment',
    servicesPhrase: 'your services',
    introPhrase: 'auto repair shops',
  },
};

// Alias mappings - map Google Place types to core contexts
const TYPE_ALIASES: Record<string, string> = {
  'hair_care': 'barber_shop',
  'hair_salon': 'barber_shop',
  'beauty_salon': 'spa',
  'nail_salon': 'spa',
  'massage': 'spa',
  'dental_clinic': 'dentist',
  'fitness_center': 'gym',
  'electrician': 'plumber',
  'locksmith': 'plumber',
  'car_dealer': 'car_repair',
  'auto_repair': 'car_repair',
};

// Niche tier mappings
const NICHE_TIERS: Record<string, string> = {
  'barber_shop': 'S_PLUS',
  'hair_care': 'S_PLUS',
  'hair_salon': 'S_PLUS',
  'beauty_salon': 'S_PLUS',
  'nail_salon': 'S_PLUS',
  'spa': 'S_PLUS',
  'massage': 'S_PLUS',
  'dentist': 'S_PLUS',
  'dental_clinic': 'S_PLUS',
  'gym': 'S',
  'fitness_center': 'S',
  'plumber': 'A',
  'electrician': 'A',
  'locksmith': 'A',
  'car_repair': 'B',
  'car_dealer': 'B',
};

// Default context for unknown types
const DEFAULT_CONTEXT: NicheContext = {
  nichePlural: 'local businesses',
  nicheClients: 'clients',
  nicheAction: 'get in touch',
  nicheKeyword: 'business',
  nicheOfferings: 'products and services',
  businessType: 'business',
  clientWord: 'clients',
  competitorPhrase: 'competitors',
  actionPhrase: 'get in touch',
  servicesPhrase: 'what you offer',
  introPhrase: 'local businesses',
};

export function getNicheContext(
  primaryType: string,
  allTypes: string[],
  businessName: string
): NicheContext {
  // Try primary type
  if (primaryType) {
    const normalizedType = primaryType.toLowerCase();
    
    // Check if it's in core contexts
    if (CORE_NICHE_CONTEXTS[normalizedType]) {
      return CORE_NICHE_CONTEXTS[normalizedType];
    }
    
    // Check aliases
    if (TYPE_ALIASES[normalizedType] && CORE_NICHE_CONTEXTS[TYPE_ALIASES[normalizedType]]) {
      return CORE_NICHE_CONTEXTS[TYPE_ALIASES[normalizedType]];
    }
  }

  // Try all types
  for (const type of allTypes) {
    const normalizedType = type.toLowerCase();
    
    if (CORE_NICHE_CONTEXTS[normalizedType]) {
      return CORE_NICHE_CONTEXTS[normalizedType];
    }
    
    if (TYPE_ALIASES[normalizedType] && CORE_NICHE_CONTEXTS[TYPE_ALIASES[normalizedType]]) {
      return CORE_NICHE_CONTEXTS[TYPE_ALIASES[normalizedType]];
    }
  }

  // Fallback to business name detection
  const nameLower = businessName.toLowerCase();
  
  const nameKeywords: Record<string, string> = {
    'barber': 'barber_shop',
    'coiffeur': 'barber_shop',
    'salon': 'barber_shop',
    'spa': 'spa',
    'massage': 'spa',
    'dent': 'dentist',
    'dental': 'dentist',
    'gym': 'gym',
    'fitness': 'gym',
    'plomb': 'plumber',
    'plumber': 'plumber',
    'electric': 'plumber',
    'électric': 'plumber',
    'garage': 'car_repair',
    'auto': 'car_repair',
  };

  for (const [keyword, contextKey] of Object.entries(nameKeywords)) {
    if (nameLower.includes(keyword) && CORE_NICHE_CONTEXTS[contextKey]) {
      return CORE_NICHE_CONTEXTS[contextKey];
    }
  }

  return DEFAULT_CONTEXT;
}

export function getNicheTier(primaryType: string, allTypes: string[]): string | null {
  // Try primary type first
  if (primaryType && NICHE_TIERS[primaryType.toLowerCase()]) {
    return NICHE_TIERS[primaryType.toLowerCase()];
  }

  // Try all types
  for (const type of allTypes) {
    if (NICHE_TIERS[type.toLowerCase()]) {
      return NICHE_TIERS[type.toLowerCase()];
    }
  }

  return null;
}

export const NICHE_CONTEXTS = CORE_NICHE_CONTEXTS;
