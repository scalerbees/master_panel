// Every table of SPEC.md section 11, plus sessions, global_settings and aishyp_status_map.
// Who may read or write what is in the hand-written migration that follows the tables (B05).
import { type SQL, sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

const bytes = customType<{ data: Buffer }>({ dataType: () => 'bytea' });

const newId = () => bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity();
const ref = () => bigint({ mode: 'number' });
/** Rupees with two decimals (B01). Read as text, so no precision is lost. */
const money = () => numeric({ precision: 14, scale: 2 });
/** A rate or share, such as 0.030000 for 3%. */
const rate = () => numeric({ precision: 9, scale: 6 });
/** Whole rupees, as shown on screen. */
const rupees = () => bigint({ mode: 'number' }).notNull();
const count = () => integer().notNull();
/** Stored in UTC (B03). */
const at = () => timestamp({ withTimezone: true });
const now = () => at().notNull().defaultNow();

const sellerRef = () => ref().notNull().references(() => sellers.id, { onDelete: 'cascade' });
const oneOf = (column: AnyPgColumn, values: readonly string[]): SQL =>
  sql`${column} in (${sql.raw(values.map((value) => `'${value}'`).join(', '))})`;

/** The order states of SPEC.md section 5.2. Test orders have no facts row. */
export const ORDER_STATES = [
  'cancelled', 'awaiting_awb', 'awb_cancelled', 'in_transit', 'delivered', 'rto', 'lost',
] as const;
/** The states a shipment can have. */
export const SHIPMENT_STATES = ['awb_cancelled', 'in_transit', 'delivered', 'rto', 'lost'] as const;
export const PLATFORMS = ['meta', 'google'] as const;

// ---------------------------------------------------------------- Core

export const sellers = pgTable('sellers', {
  id: newId(),
  code: text().notNull().unique(),
  display_name: text().notNull(),
  status: text().notNull().default('live'),
  went_live_on: date().notNull(),
  first_name: text(),
  last_name: text(),
  email: text(),
  contact_number: text(),
  whatsapp_number: text(),
  additional_login_number: text(),
  custom_domain: text(),
  description: text(),
  payment_modes: text().array().notNull().default(sql`'{}'`),
  profile_picture: bytes(),
  profile_picture_type: text(),
  shopify_store: text().unique(),
  store_created_on: date(),
  aishyp_customer_code: text(),
  time_zone: text().notNull().default('Asia/Kolkata'),
  created_at: now(),
  created_by: ref().references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
}, (t) => [
  check('sellers_code_format', sql`${t.code} ~ '^SB-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$'`),
  check('sellers_status', oneOf(t.status, ['setup', 'live', 'closed'])),
  check('sellers_payment_modes', sql`${t.payment_modes} <@ array['online', 'cod', 'partial_cod']`),
  check('sellers_shopify_store', sql`${t.shopify_store} ~ '^[a-z0-9][a-z0-9-]*[.]myshopify[.]com$'`),
]);

export const sellerBilling = pgTable('seller_billing', {
  seller_id: sellerRef().primaryKey(),
  gst_number: text().notNull(),
  company_name: text().notNull(),
  billing_address: text().notNull(),
  pincode: text().notNull(),
  city: text().notNull(),
  state: text().notNull(),
  updated_at: now(),
  updated_by: ref().references(() => users.id, { onDelete: 'set null' }),
}, (t) => [
  check('seller_billing_gst_number', sql`length(${t.gst_number}) = 15`),
  check('seller_billing_pincode', sql`${t.pincode} ~ '^[0-9]{6}$'`),
]);

/** One row per seller, rate and start date (B10). The commission is a share: 0.03 is 3%. */
export const sellerSettings = pgTable('seller_settings', {
  seller_id: sellerRef(),
  setting: text().notNull(),
  starts_on: date().notNull(),
  value: numeric({ precision: 12, scale: 6 }).notNull(),
  set_at: now(),
  set_by: ref().references(() => users.id, { onDelete: 'set null' }),
}, (t) => [
  primaryKey({ columns: [t.seller_id, t.setting, t.starts_on] }),
  check('seller_settings_setting', oneOf(t.setting, ['flat_shipping_fee', 'commission_rate'])),
  check('seller_settings_value', sql`${t.value} >= 0 and (${t.setting} <> 'commission_rate' or ${t.value} < 1)`),
]);

/** Settings with one value for all sellers (SPEC.md section 13). */
export const globalSettings = pgTable('global_settings', {
  setting: text().notNull(),
  starts_on: date().notNull(),
  value: numeric({ precision: 12, scale: 6 }).notNull(),
  set_at: now(),
}, (t) => [
  primaryKey({ columns: [t.setting, t.starts_on] }),
  check('global_settings_setting', oneOf(t.setting, [
    'gst_rate', 'default_rto_pct', 'missing_cost_pct', 'predicted_weeks', 'month_settle_day',
  ])),
]);

export const users = pgTable('users', {
  id: newId(),
  /** The seller ID for a seller, the e-mail address for the team (B43). */
  login_name: text().notNull(),
  role: text().notNull(),
  seller_id: ref().references((): AnyPgColumn => sellers.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  /** Empty until an admin sets a password. Nobody can sign in with an empty one. */
  password_hash: text(),
  password_set_at: at(),
  status: text().notNull().default('active'),
  failed_attempts: smallint().notNull().default(0),
  locked_until: at(),
  last_login_at: at(),
  created_at: now(),
}, (t) => [
  uniqueIndex('users_login_name_key').on(sql`lower(${t.login_name})`),
  uniqueIndex('users_one_login_per_seller').on(t.seller_id),
  check('users_role', oneOf(t.role, ['seller', 'team', 'admin'])),
  check('users_status', oneOf(t.status, ['active', 'locked', 'switched_off'])),
  check('users_seller_only_for_sellers', sql`(${t.role} = 'seller') = (${t.seller_id} is not null)`),
]);

export const adAccounts = pgTable('ad_accounts', {
  seller_id: sellerRef(),
  platform: text().notNull(),
  account_id: text().notNull(),
  name: text(),
  currency: text(),
  time_zone: text(),
  is_active: boolean().notNull().default(true),
  access_checked_at: at(),
  access_result: text(),
  access_error: text(),
}, (t) => [
  primaryKey({ columns: [t.seller_id, t.platform, t.account_id] }),
  check('ad_accounts_platform', oneOf(t.platform, PLATFORMS)),
  check('ad_accounts_access_result', oneOf(t.access_result, ['can_read', 'no_access'])),
]);

/** Every column ending in _encrypted is encrypted before it gets here (B13). */
export const connections = pgTable('connections', {
  id: newId(),
  system: text().notNull(),
  seller_id: ref().references(() => sellers.id, { onDelete: 'cascade' }),
  kind: text().notNull(),
  client_id: text(),
  secret_encrypted: bytes(),
  permissions: text().array().notNull().default(sql`'{}'`),
  access_token_encrypted: bytes(),
  access_token_expires_at: at(),
  key_version: smallint().notNull().default(1),
  secret_saved_at: at(),
  last_checked_at: at(),
  status: text().notNull().default('not_checked'),
  last_error: text(),
}, (t) => [
  unique('connections_system_seller_key').on(t.system, t.seller_id).nullsNotDistinct(),
  check('connections_system', oneOf(t.system, ['shopify', 'aishyp', 'meta'])),
  check('connections_kind', oneOf(t.kind, ['client_credentials', 'existing_token', 'api_key'])),
  check('connections_status', oneOf(t.status, ['not_checked', 'connected', 'failed'])),
]);

export const orders = pgTable('orders', {
  seller_id: sellerRef(),
  order_id: text().notNull(),
  legacy_id: text(),
  name: text().notNull(),
  created_at: at().notNull(),
  // The IST day, its Monday and its month come from created_at, so they can never disagree with it (B03).
  ist_date: date().notNull().generatedAlwaysAs(sql`((created_at at time zone 'Asia/Kolkata')::date)`),
  week_start: date().notNull().generatedAlwaysAs(sql`(date_trunc('week', created_at at time zone 'Asia/Kolkata')::date)`),
  month_start: date().notNull().generatedAlwaysAs(sql`(date_trunc('month', created_at at time zone 'Asia/Kolkata')::date)`),
  updated_at: at().notNull(),
  cancelled_at: at(),
  cancel_reason: text(),
  is_test: boolean().notNull().default(false),
  order_value: money().notNull(),
  current_total: money(),
  refunded_total: money(),
  discount: money(),
  shipping_charged: money(),
  tax: money(),
  currency: text().notNull().default('INR'),
  payment_mode: text(),
  financial_status: text(),
  pincode: text(),
  city: text(),
  state: text(),
  sales_channel: text(),
  utm: jsonb(),
  tags: text().array().notNull().default(sql`'{}'`),
}, (t) => [
  primaryKey({ columns: [t.seller_id, t.order_id] }),
  index('orders_seller_date').on(t.seller_id, t.ist_date),
  index('orders_seller_week').on(t.seller_id, t.week_start),
  index('orders_seller_month').on(t.seller_id, t.month_start),
  index('orders_seller_name').on(t.seller_id, t.name),
]);

export const orderItems = pgTable('order_items', {
  seller_id: ref().notNull(),
  line_item_id: text().notNull(),
  order_id: text().notNull(),
  variant_id: text(),
  sku: text(),
  title: text().notNull(),
  quantity: integer().notNull(),
  /** Per unit, before and after discounts. A missing cost is worked from the second one (B27). */
  selling_price: money().notNull(),
  discounted_price: money().notNull(),
  /** Per unit, saved when the order is first pulled. A trigger refuses any later change (B09). */
  unit_cost: money().notNull(),
  cost_source: text().notNull(),
  cost_captured_at: now(),
}, (t) => [
  primaryKey({ columns: [t.seller_id, t.line_item_id] }),
  foreignKey({ columns: [t.seller_id, t.order_id], foreignColumns: [orders.seller_id, orders.order_id] }).onDelete('cascade'),
  index('order_items_seller_order').on(t.seller_id, t.order_id),
  index('order_items_seller_variant').on(t.seller_id, t.variant_id),
  check('order_items_cost_source', oneOf(t.cost_source, ['shopify', 'estimated'])),
  check('order_items_quantity', sql`${t.quantity} >= 0`),
]);

export const variantCosts = pgTable('variant_costs', {
  seller_id: sellerRef(),
  variant_id: text().notNull(),
  captured_at: at().notNull(),
  unit_cost: money(),
  currency: text().notNull().default('INR'),
}, (t) => [primaryKey({ columns: [t.seller_id, t.variant_id, t.captured_at] })]);

export const shipments = pgTable('shipments', {
  seller_id: ref().notNull(),
  awb: text().notNull(),
  order_id: text().notNull(),
  aishyp_uuid: text(),
  courier: text(),
  service: text(),
  created_at: at(),
  cancelled_at: at(),
  cancelled_before_pickup: boolean().notNull().default(false),
  source_status: text(),
  state: text().notNull(),
  picked_up_at: at(),
  delivered_at: at(),
  rto_at: at(),
  weight_kg: numeric({ precision: 9, scale: 3 }),
  is_final: boolean().notNull().default(false),
  last_checked_at: at(),
}, (t) => [
  primaryKey({ columns: [t.seller_id, t.awb] }),
  foreignKey({ columns: [t.seller_id, t.order_id], foreignColumns: [orders.seller_id, orders.order_id] }).onDelete('cascade'),
  index('shipments_seller_order').on(t.seller_id, t.order_id),
  index('shipments_seller_open').on(t.seller_id).where(sql`not ${t.is_final}`),
  check('shipments_state', oneOf(t.state, SHIPMENT_STATES)),
]);

export const shipmentEvents = pgTable('shipment_events', {
  seller_id: ref().notNull(),
  awb: text().notNull(),
  happened_at: at().notNull(),
  source_status: text().notNull(),
  place: text(),
  raw_id: ref().references(() => rawAishypTracking.id, { onDelete: 'set null' }),
}, (t) => [
  primaryKey({ columns: [t.seller_id, t.awb, t.happened_at, t.source_status] }),
  foreignKey({ columns: [t.seller_id, t.awb], foreignColumns: [shipments.seller_id, shipments.awb] }).onDelete('cascade'),
]);

/** Money back to the seller is positive, an extra charge is negative. */
export const shippingLedger = pgTable('shipping_ledger', {
  id: newId(),
  seller_id: sellerRef(),
  source_line_id: text().notNull(),
  order_id: text(),
  awb: text(),
  type: text().notNull(),
  amount: money().notNull(),
  posted_on: date().notNull(),
  description: text(),
}, (t) => [
  unique('shipping_ledger_seller_line').on(t.seller_id, t.source_line_id),
  foreignKey({ columns: [t.seller_id, t.order_id], foreignColumns: [orders.seller_id, orders.order_id] }).onDelete('cascade'),
  index('shipping_ledger_seller_order').on(t.seller_id, t.order_id),
  check('shipping_ledger_type', oneOf(t.type, ['fee', 'refund', 'weight_difference', 'compensation', 'other'])),
]);

/** Spend as the platform reports it, without GST. The 18% is added in the calculation. */
export const adSpendDaily = pgTable('ad_spend_daily', {
  seller_id: ref().notNull(),
  platform: text().notNull(),
  account_id: text().notNull(),
  date: date().notNull(),
  spend_ex_gst: money().notNull(),
  currency: text().notNull().default('INR'),
  pulled_at: now(),
}, (t) => [
  primaryKey({ columns: [t.seller_id, t.platform, t.account_id, t.date] }),
  foreignKey({
    columns: [t.seller_id, t.platform, t.account_id],
    foreignColumns: [adAccounts.seller_id, adAccounts.platform, adAccounts.account_id],
  }).onDelete('cascade'),
  index('ad_spend_daily_seller_date').on(t.seller_id, t.date),
]);

/** AiShyp's status values and the state each one means (O1). A value not listed counts as in transit. */
export const aishypStatusMap = pgTable('aishyp_status_map', {
  source_status: text().primaryKey(),
  state: text().notNull(),
  is_final: boolean().notNull().default(false),
  note: text(),
  updated_at: now(),
  updated_by: ref().references(() => users.id, { onDelete: 'set null' }),
}, (t) => [check('aishyp_status_map_state', oneOf(t.state, SHIPMENT_STATES))]);

// ---------------------------------------------------------------- Raw (only ever added to)

const rawColumns = () => ({
  id: newId(),
  seller_id: sellerRef(),
  payload: jsonb().notNull(),
  payload_hash: text().notNull(),
  sync_run_id: ref().references(() => syncRuns.id, { onDelete: 'set null' }),
  pulled_at: now(),
});

export const rawShopifyOrders = pgTable('raw_shopify_orders', {
  ...rawColumns(),
  order_id: text().notNull(),
  api_version: text().notNull(),
}, (t) => [index('raw_shopify_orders_newest').on(t.seller_id, t.order_id, t.pulled_at)]);

export const rawAishypTracking = pgTable('raw_aishyp_tracking', {
  ...rawColumns(),
  awb: text(),
  reference: text().notNull(),
  endpoint: text().notNull(),
}, (t) => [
  index('raw_aishyp_tracking_newest').on(t.seller_id, t.reference, t.pulled_at),
  index('raw_aishyp_tracking_awb').on(t.seller_id, t.awb, t.pulled_at),
]);

export const rawAishypLedger = pgTable('raw_aishyp_ledger', {
  ...rawColumns(),
  source: text().notNull(),
  source_line_id: text(),
}, (t) => [
  unique('raw_aishyp_ledger_line').on(t.seller_id, t.payload_hash),
  check('raw_aishyp_ledger_source', oneOf(t.source, ['feed', 'upload'])),
]);

export const rawAdInsights = pgTable('raw_ad_insights', {
  ...rawColumns(),
  platform: text().notNull(),
  account_id: text().notNull(),
  date: date().notNull(),
  api_version: text().notNull(),
}, (t) => [
  index('raw_ad_insights_newest').on(t.seller_id, t.platform, t.account_id, t.date, t.pulled_at),
  check('raw_ad_insights_platform', oneOf(t.platform, PLATFORMS)),
]);

// ---------------------------------------------------------------- Derived (can be rebuilt from Core)

export const orderFacts = pgTable('order_facts', {
  seller_id: ref().notNull(),
  order_id: text().notNull(),
  state: text().notNull(),
  order_date: date().notNull(),
  week_start: date().notNull(),
  month_start: date().notNull(),
  order_value: money().notNull(),
  awb_count: smallint().notNull(),
  awb_cancelled_count: smallint().notNull(),
  shipping_charge: money().notNull(),
  shipping_adjustment: money().notNull(),
  adjustment_is_estimated: boolean().notNull().default(false),
  /** The cost if the order ships, and the cost that counts in its present state. */
  product_cost_if_shipped: money().notNull(),
  product_cost: money().notNull(),
  fee: money().notNull(),
  is_predicted: boolean().notNull(),
  cost_is_estimated: boolean().notNull(),
  payment_mode: text(),
  pincode: text(),
  delivery_state: text(),
  calculated_at: now(),
}, (t) => [
  primaryKey({ columns: [t.seller_id, t.order_id] }),
  foreignKey({ columns: [t.seller_id, t.order_id], foreignColumns: [orders.seller_id, orders.order_id] }).onDelete('cascade'),
  index('order_facts_seller_week').on(t.seller_id, t.week_start),
  index('order_facts_seller_month').on(t.seller_id, t.month_start),
  check('order_facts_state', oneOf(t.state, ORDER_STATES)),
]);

/** Home page numbers (SPEC.md section 6). Orders and revenue leave out what Shopify marks cancelled. */
export const dailyMetrics = pgTable('daily_metrics', {
  seller_id: sellerRef(),
  date: date().notNull(),
  orders_placed: count(),
  cancelled: count(),
  orders: count(),
  gross_revenue: money().notNull(),
  ad_spend_ex_gst: money().notNull(),
  ad_spend_incl_gst: rupees(),
  awbs: count(),
  delivered: count(),
  rto: count(),
  lost: count(),
  calculated_at: now(),
}, (t) => [primaryKey({ columns: [t.seller_id, t.date] })]);

const pnlColumns = () => ({
  id: newId(),
  seller_id: sellerRef(),
  is_predicted: boolean().notNull(),
  settles_on: date().notNull(),
  total_orders: count(),
  cancelled_orders: count(),
  awaiting_awb: count(),
  awb_generated_orders: count(),
  in_transit_orders: count(),
  delivered_orders: count(),
  rto_orders: count(),
  lost_orders: count(),
  rto_pct: rate().notNull(),
  delivered_pct: rate().notNull(),
  gross_revenue: rupees(),
  total_sales: rupees(),
  shipping_charge: rupees(),
  shipping_adjusted: rupees(),
  marketing_spend: rupees(),
  meta_spend: rupees(),
  google_spend: rupees(),
  scalerbees_fees: rupees(),
  net_sum_a: rupees(),
  product_cost_b: rupees(),
  net_profit: rupees(),
  /** The period inputs of SPEC.md section 5.4.1, so a past figure can be traced (P16). */
  inputs: jsonb().notNull(),
  in_transit_count: count(),
  sync_run_id: ref().references(() => syncRuns.id, { onDelete: 'set null' }),
  is_newest: boolean().notNull(),
  calculated_at: now(),
});

const rowsAddUp = (t: Record<
  'total_orders' | 'cancelled_orders' | 'awb_generated_orders' | 'delivered_orders' | 'rto_orders' | 'lost_orders' |
  'total_sales' | 'shipping_charge' | 'shipping_adjusted' | 'marketing_spend' | 'meta_spend' | 'google_spend' |
  'scalerbees_fees' | 'net_sum_a' | 'product_cost_b' | 'net_profit', AnyPgColumn>): SQL => sql`
  ${t.total_orders} = ${t.cancelled_orders} + ${t.awb_generated_orders}
  and ${t.awb_generated_orders} = ${t.delivered_orders} + ${t.rto_orders} + ${t.lost_orders}
  and ${t.marketing_spend} = ${t.meta_spend} + ${t.google_spend}
  and ${t.net_sum_a} = ${t.total_sales} + ${t.shipping_charge} + ${t.shipping_adjusted} + ${t.marketing_spend} + ${t.scalerbees_fees}
  and ${t.net_profit} = ${t.net_sum_a} + ${t.product_cost_b}`;

export const pnlWeekly = pgTable('pnl_weekly', {
  ...pnlColumns(),
  week_start: date().notNull(),
  /** Empty for a settled week. */
  predicted_rto_pct: rate(),
}, (t) => [
  index('pnl_weekly_seller_week').on(t.seller_id, t.week_start),
  uniqueIndex('pnl_weekly_one_newest').on(t.seller_id, t.week_start).where(sql`${t.is_newest}`),
  check('pnl_weekly_monday', sql`extract(isodow from ${t.week_start}) = 1`),
  check('pnl_weekly_rows_add_up', rowsAddUp(t)),
]);

export const pnlMonthly = pgTable('pnl_monthly', {
  ...pnlColumns(),
  month_start: date().notNull(),
  /** The predicted RTO % used for each week that is not settled yet. Empty for a settled month. */
  predicted_rto_pct_by_week: jsonb(),
}, (t) => [
  index('pnl_monthly_seller_month').on(t.seller_id, t.month_start),
  uniqueIndex('pnl_monthly_one_newest').on(t.seller_id, t.month_start).where(sql`${t.is_newest}`),
  check('pnl_monthly_first_day', sql`extract(day from ${t.month_start}) = 1`),
  check('pnl_monthly_rows_add_up', rowsAddUp(t)),
]);

export const rtoPredictions = pgTable('rto_predictions', {
  id: newId(),
  seller_id: sellerRef(),
  week_start: date().notNull(),
  predicted_rto_pct: rate().notNull(),
  method: text().notNull(),
  inputs: jsonb().notNull(),
  sync_run_id: ref().references(() => syncRuns.id, { onDelete: 'set null' }),
  calculated_at: now(),
}, (t) => [
  index('rto_predictions_newest').on(t.seller_id, t.week_start, t.calculated_at),
  check('rto_predictions_monday', sql`extract(isodow from ${t.week_start}) = 1`),
]);

// ---------------------------------------------------------------- App

/** One row per job run. A run for every seller at once has no seller. */
export const syncRuns = pgTable('sync_runs', {
  id: newId(),
  job: text().notNull(),
  source: text(),
  seller_id: ref().references((): AnyPgColumn => sellers.id, { onDelete: 'cascade' }),
  trigger: text().notNull().default('schedule'),
  started_by: ref().references((): AnyPgColumn => users.id, { onDelete: 'set null' }),
  started_at: now(),
  finished_at: at(),
  status: text().notNull().default('running'),
  rows_read: integer().notNull().default(0),
  rows_changed: integer().notNull().default(0),
  error: text(),
}, (t) => [
  index('sync_runs_seller_job').on(t.seller_id, t.job, t.started_at),
  check('sync_runs_trigger', oneOf(t.trigger, ['schedule', 'manual', 'onboarding'])),
  check('sync_runs_status', oneOf(t.status, ['queued', 'running', 'succeeded', 'failed'])),
]);

/** Kept when a user or a seller is removed, so it names both in words as well. */
export const auditLog = pgTable('audit_log', {
  id: newId(),
  user_id: ref().references(() => users.id, { onDelete: 'set null' }),
  user_name: text().notNull(),
  role: text().notNull(),
  action: text().notNull(),
  seller_id: ref().references(() => sellers.id, { onDelete: 'set null' }),
  seller_code: text(),
  made_for_seller: boolean().notNull().default(false),
  in_view_as: boolean().notNull().default(false),
  /** Old and new value. Never a secret: a changed secret is logged as "replaced". */
  detail: jsonb(),
  ip_address: text(),
  happened_at: now(),
}, (t) => [
  index('audit_log_seller_time').on(t.seller_id, t.happened_at),
  index('audit_log_user_time').on(t.user_id, t.happened_at),
]);

export const exportsTable = pgTable('exports', {
  id: newId(),
  user_id: ref().references(() => users.id, { onDelete: 'set null' }),
  seller_id: ref().references(() => sellers.id, { onDelete: 'cascade' }),
  period_type: text().notNull(),
  period_from: date(),
  period_to: date(),
  format: text().notNull(),
  file_name: text().notNull(),
  rows_written: count(),
  created_at: now(),
}, (t) => [
  index('exports_seller_time').on(t.seller_id, t.created_at),
  check('exports_period_type', oneOf(t.period_type, ['weekly', 'monthly'])),
  check('exports_format', oneOf(t.format, ['csv', 'xlsx'])),
]);

export const sessions = pgTable('sessions', {
  /** A hash of the cookie, so a copy of this table signs nobody in. */
  token_hash: text().primaryKey(),
  user_id: ref().notNull().references(() => users.id, { onDelete: 'cascade' }),
  view_as_seller_id: ref().references(() => sellers.id, { onDelete: 'set null' }),
  keep_signed_in: boolean().notNull().default(false),
  created_at: now(),
  last_seen_at: now(),
  expires_at: at().notNull(),
}, (t) => [index('sessions_user').on(t.user_id), index('sessions_expiry').on(t.expires_at)]);
