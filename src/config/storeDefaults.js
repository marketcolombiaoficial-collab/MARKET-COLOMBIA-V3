export const STORE_DEFAULTS = {
  store_name: 'Market Colombia',
  slogan: 'De Colombia para todo el mundo.',
  sub_slogan: 'Buenos precios, productos reales.',
  hero_title: 'Compra directo, seguro y a precios reales en toda Colombia',
  hero_subtitle:
    'Catálogo seleccionado con precios claros en COP. Sin descuentos falsos ni precios inflados.',
  contact_email: 'marketcolombia.oficial@gmail.com',
};

export const DEFAULT_STORE_SETTINGS = {
  store_name: STORE_DEFAULTS.store_name,
  slogan: STORE_DEFAULTS.slogan,
  sub_slogan: STORE_DEFAULTS.sub_slogan,
  contact_email: STORE_DEFAULTS.contact_email,
};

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
