export const THEME_PRESETS = {
  classic_navy_gold: {
    id: 'classic_navy_gold',
    label: 'Clásico Azul & Oro',
    description: 'Identidad original Market Colombia',
    primary: '#123B5D',
    primaryDark: '#0C2942',
    accent: '#F2C14E',
    accentText: '#123B5D',
    bg: '#F8FAFC',
    surface: '#FFFFFF',
    text: '#0F172A',
    mutedText: '#475569',
    border: '#E2E8F0',
  },
  dark_exec: {
    id: 'dark_exec',
    label: 'Ejecutivo Oscuro',
    description: 'Contraste alto estilo vitrina premium',
    primary: '#0F172A',
    primaryDark: '#020617',
    accent: '#F59E0B',
    accentText: '#0F172A',
    bg: '#F1F5F9',
    surface: '#FFFFFF',
    text: '#0F172A',
    mutedText: '#334155',
    border: '#CBD5E1',
  },
  emerald_co: {
    id: 'emerald_co',
    label: 'Esmeralda Colombia',
    description: 'Tonos verdes frescos con acento dorado',
    primary: '#065F46',
    primaryDark: '#064E3B',
    accent: '#FBBF24',
    accentText: '#064E3B',
    bg: '#F0FDF4',
    surface: '#FFFFFF',
    text: '#064E3B',
    mutedText: '#374151',
    border: '#D1FAE5',
  },
  ruby_modern: {
    id: 'ruby_modern',
    label: 'Rubí & Pizarra',
    description: 'Enfoque comercial de alto impacto',
    primary: '#881337',
    primaryDark: '#4C0519',
    accent: '#FACC15',
    accentText: '#4C0519',
    bg: '#FFF1F2',
    surface: '#FFFFFF',
    text: '#1E293B',
    mutedText: '#475569',
    border: '#FECDD3',
  },
  clean_minimal: {
    id: 'clean_minimal',
    label: 'Minimalista Nieve',
    description: 'Limpio, neutro y enfocado en producto',
    primary: '#1E293B',
    primaryDark: '#0F172A',
    accent: '#0EA5E9',
    accentText: '#FFFFFF',
    bg: '#FFFFFF',
    surface: '#F8FAFC',
    text: '#0F172A',
    mutedText: '#64748B',
    border: '#E2E8F0',
  },
};

export const TABS_STYLE_OPTIONS = [
  {
    id: 'pills',
    label: 'Píldoras modernas',
    description: 'Botones redondeados con relleno activo',
  },
  {
    id: 'underline',
    label: 'Subrayado editorial',
    description: 'Barra limpia con indicador inferior',
  },
  {
    id: 'cards',
    label: 'Tarjetas compactas',
    description: 'Bloques marcados con borde y relieve suave',
  },
];

export const DEFAULT_HOME_SECTIONS = [
  {
    id: 'announcement_bar',
    type: 'announcement',
    label: 'Barra superior de anuncio',
    enabled: true,
    order: 1,
    text: 'Envíos a toda Colombia · Pagos claros en COP y soporte directo',
    badge: 'OFICIAL',
  },
  {
    id: 'hero_banner',
    type: 'hero',
    label: 'Portada principal (Hero)',
    enabled: true,
    order: 2,
    ctaLabel: 'Explorar catálogo',
    ctaHref: '#catalogo',
    imageUrl: '',
  },
  {
    id: 'categories_strip',
    type: 'categories',
    label: 'Barra de categorías',
    enabled: true,
    order: 3,
  },
  {
    id: 'recent_strip',
    type: 'recent',
    label: 'Vistos recientemente',
    enabled: true,
    order: 4,
  },
  {
    id: 'catalog_grid',
    type: 'catalog',
    label: 'Catálogo principal de productos',
    enabled: true,
    order: 5,
  },
];

export const DEFAULT_NAV_LINKS = [
  { id: 'home', label: 'Inicio', to: '/', enabled: true },
  { id: 'profile', label: 'Mi Perfil', to: '/perfil', enabled: true },
  { id: 'cart', label: 'Carrito', to: '/perfil?tab=cart', enabled: true },
];

export const DEFAULT_MASTER_CONFIG = {
  site_url: 'https://market-colombia-v3.vercel.app',
  logo_url: '',
  favicon_url: '',
  whatsapp_support: '',
  instagram_url: '',
  tiktok_url: '',
  facebook_url: '',
  footer_note: 'Precios claros en pesos colombianos (COP).',
  maintenance_mode: false,
  maintenance_message: 'Estamos actualizando el catálogo. Volvemos en unos minutos.',
  theme_preset: 'classic_navy_gold',
  custom_colors: {
    primary: '#123B5D',
    primaryDark: '#0C2942',
    accent: '#F2C14E',
    accentText: '#123B5D',
    bg: '#F8FAFC',
    surface: '#FFFFFF',
  },
  profile_tabs_style: 'pills',
  admin_tabs_style: 'pills',
  home_sections: DEFAULT_HOME_SECTIONS,
  nav_links: DEFAULT_NAV_LINKS,
};

export const STORE_DEFAULTS = {
  store_name: 'Market Colombia',
  slogan: 'De Colombia para todo el mundo.',
  sub_slogan: 'Buenos precios, productos reales.',
  hero_title: 'Compra directo, seguro y a precios reales en toda Colombia',
  hero_subtitle:
    'Catálogo seleccionado con precios claros en COP. Sin descuentos falsos ni precios inflados.',
  contact_email: 'marketcolombia.oficial@gmail.com',
  master_config: DEFAULT_MASTER_CONFIG,
};

export const DEFAULT_STORE_SETTINGS = {
  store_name: STORE_DEFAULTS.store_name,
  slogan: STORE_DEFAULTS.slogan,
  sub_slogan: STORE_DEFAULTS.sub_slogan,
  hero_title: STORE_DEFAULTS.hero_title,
  hero_subtitle: STORE_DEFAULTS.hero_subtitle,
  contact_email: STORE_DEFAULTS.contact_email,
  master_config: DEFAULT_MASTER_CONFIG,
};

export function resolveMasterConfig(rawSettings = {}) {
  const incoming =
    rawSettings?.master_config && typeof rawSettings.master_config === 'object'
      ? rawSettings.master_config
      : {};
  const presetKey =
    incoming.theme_preset && THEME_PRESETS[incoming.theme_preset]
      ? incoming.theme_preset
      : DEFAULT_MASTER_CONFIG.theme_preset;
  const presetBase = THEME_PRESETS[presetKey] || THEME_PRESETS.classic_navy_gold;
  const customColors =
    incoming.custom_colors && typeof incoming.custom_colors === 'object'
      ? incoming.custom_colors
      : {};

  return {
    ...DEFAULT_MASTER_CONFIG,
    ...incoming,
    theme_preset: presetKey,
    custom_colors: {
      primary: customColors.primary || presetBase.primary,
      primaryDark: customColors.primaryDark || presetBase.primaryDark,
      accent: customColors.accent || presetBase.accent,
      accentText: customColors.accentText || presetBase.accentText,
      bg: customColors.bg || presetBase.bg,
      surface: customColors.surface || presetBase.surface,
    },
    home_sections:
      Array.isArray(incoming.home_sections) && incoming.home_sections.length > 0
        ? incoming.home_sections
        : DEFAULT_HOME_SECTIONS,
    nav_links:
      Array.isArray(incoming.nav_links) && incoming.nav_links.length > 0
        ? incoming.nav_links
        : DEFAULT_NAV_LINKS,
  };
}

export function buildThemeCssVars(masterConfig) {
  const resolved = resolveMasterConfig({ master_config: masterConfig });
  const c = resolved.custom_colors;
  return {
    '--mc-primary': c.primary,
    '--mc-primary-dark': c.primaryDark,
    '--mc-accent': c.accent,
    '--mc-accent-text': c.accentText,
    '--mc-bg': c.bg,
    '--mc-surface': c.surface,
  };
}

export function getTabVariantClasses(styleId = 'pills', isActive = false) {
  if (styleId === 'underline') {
    return isActive
      ? 'border-b-2 border-[var(--mc-primary,#123B5D)] text-[var(--mc-primary,#123B5D)] font-black rounded-none bg-transparent'
      : 'border-b-2 border-transparent text-slate-600 hover:text-slate-900 font-bold rounded-none bg-transparent';
  }
  if (styleId === 'cards') {
    return isActive
      ? 'bg-[var(--mc-primary,#123B5D)] text-white border-2 border-[var(--mc-accent,#F2C14E)] shadow-md rounded-2xl font-extrabold'
      : 'bg-white text-slate-700 border-2 border-slate-200 hover:border-slate-400 rounded-2xl font-bold';
  }
  return isActive
    ? 'bg-[var(--mc-primary,#123B5D)] text-white shadow-md rounded-xl font-extrabold'
    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100 rounded-xl font-bold';
}

export const SHIPPING_MODES = [];

export const ORDER_STATUSES = [
  'Nuevo',
  'En preparación',
  'Enviado',
  'Entregado',
  'Cancelado',
];

// =========================================================
// CONSTANTES DEL BLOQUE 6 (Market Colombia)
// =========================================================
export const HIGH_VALUE_ORDER_THRESHOLD_COP = 500000;
export const DISPUTE_WINDOW_DAYS = 7;
export const MANUAL_REVIEW_RETURN_LIMIT = 5;
export const DEFAULT_PROCESSING_SLA_HOURS = 48;

export const PACKAGE_STATUSES = [
  'Procesando',
  'Enviado',
  'En ciudad o localidad de entrega',
  'Primer intento de entrega',
  'Segundo intento de entrega',
  'Tercer intento de entrega',
  'Entregado',
  'Retornado por 3.er intento fallido',
];

export const DELIVERY_FAIL_REASONS = [
  'No atendieron en el domicilio (nadie abrió)',
  'No contestó al llamado / contacto',
  'Dirección incompleta o difícil de ubicar',
  'Zona restringida o cerrada',
  'Otro (requiere nota obligatoria)',
];

export const DISPUTE_REASON_OPTIONS = [
  { code: 'wrong_variant', label: 'Talla o modelo distinto', isCritical: false },
  { code: 'damaged', label: 'Llegó dañado', isCritical: false },
  { code: 'missing_part', label: 'Faltó una pieza', isCritical: false },
  { code: 'empty_box', label: 'Caja vacía', isCritical: true },
  { code: 'other', label: 'Otro', isCritical: false },
];

export const WAREHOUSE_STAGES = [
  'En tránsito para la bodega',
  'Recibido en bodega',
  'Cerrado',
];

export const PROOF_STATUSES = {
  uploaded: 'Cargada / Generada',
  sent: 'Enviada al cliente',
  viewed: 'Vista por el comprador',
};
