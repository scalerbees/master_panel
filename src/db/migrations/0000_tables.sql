CREATE TABLE "ad_accounts" (
	"seller_id" bigint NOT NULL,
	"platform" text NOT NULL,
	"account_id" text NOT NULL,
	"name" text,
	"currency" text,
	"time_zone" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"access_checked_at" timestamp with time zone,
	"access_result" text,
	"access_error" text,
	CONSTRAINT "ad_accounts_seller_id_platform_account_id_pk" PRIMARY KEY("seller_id","platform","account_id"),
	CONSTRAINT "ad_accounts_platform" CHECK ("ad_accounts"."platform" in ('meta', 'google')),
	CONSTRAINT "ad_accounts_access_result" CHECK ("ad_accounts"."access_result" in ('can_read', 'no_access'))
);
--> statement-breakpoint
CREATE TABLE "ad_spend_daily" (
	"seller_id" bigint NOT NULL,
	"platform" text NOT NULL,
	"account_id" text NOT NULL,
	"date" date NOT NULL,
	"spend_ex_gst" numeric(14, 2) NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"pulled_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_spend_daily_seller_id_platform_account_id_date_pk" PRIMARY KEY("seller_id","platform","account_id","date")
);
--> statement-breakpoint
CREATE TABLE "aishyp_status_map" (
	"source_status" text PRIMARY KEY NOT NULL,
	"state" text NOT NULL,
	"is_final" boolean DEFAULT false NOT NULL,
	"note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" bigint,
	CONSTRAINT "aishyp_status_map_state" CHECK ("aishyp_status_map"."state" in ('awb_cancelled', 'in_transit', 'delivered', 'rto', 'lost'))
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" bigint,
	"user_name" text NOT NULL,
	"role" text NOT NULL,
	"action" text NOT NULL,
	"seller_id" bigint,
	"seller_code" text,
	"made_for_seller" boolean DEFAULT false NOT NULL,
	"in_view_as" boolean DEFAULT false NOT NULL,
	"detail" jsonb,
	"ip_address" text,
	"happened_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "connections" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "connections_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"system" text NOT NULL,
	"seller_id" bigint,
	"kind" text NOT NULL,
	"client_id" text,
	"secret_encrypted" "bytea",
	"permissions" text[] DEFAULT '{}' NOT NULL,
	"access_token_encrypted" "bytea",
	"access_token_expires_at" timestamp with time zone,
	"key_version" smallint DEFAULT 1 NOT NULL,
	"secret_saved_at" timestamp with time zone,
	"last_checked_at" timestamp with time zone,
	"status" text DEFAULT 'not_checked' NOT NULL,
	"last_error" text,
	CONSTRAINT "connections_system_seller_key" UNIQUE NULLS NOT DISTINCT("system","seller_id"),
	CONSTRAINT "connections_system" CHECK ("connections"."system" in ('shopify', 'aishyp', 'meta')),
	CONSTRAINT "connections_kind" CHECK ("connections"."kind" in ('client_credentials', 'existing_token', 'api_key')),
	CONSTRAINT "connections_status" CHECK ("connections"."status" in ('not_checked', 'connected', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "daily_metrics" (
	"seller_id" bigint NOT NULL,
	"date" date NOT NULL,
	"orders_placed" integer NOT NULL,
	"cancelled" integer NOT NULL,
	"orders" integer NOT NULL,
	"gross_revenue" numeric(14, 2) NOT NULL,
	"ad_spend_ex_gst" numeric(14, 2) NOT NULL,
	"ad_spend_incl_gst" bigint NOT NULL,
	"awbs" integer NOT NULL,
	"delivered" integer NOT NULL,
	"rto" integer NOT NULL,
	"lost" integer NOT NULL,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "daily_metrics_seller_id_date_pk" PRIMARY KEY("seller_id","date")
);
--> statement-breakpoint
CREATE TABLE "exports" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "exports_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" bigint,
	"seller_id" bigint,
	"period_type" text NOT NULL,
	"period_from" date,
	"period_to" date,
	"format" text NOT NULL,
	"file_name" text NOT NULL,
	"rows_written" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exports_period_type" CHECK ("exports"."period_type" in ('weekly', 'monthly')),
	CONSTRAINT "exports_format" CHECK ("exports"."format" in ('csv', 'xlsx'))
);
--> statement-breakpoint
CREATE TABLE "global_settings" (
	"setting" text NOT NULL,
	"starts_on" date NOT NULL,
	"value" numeric(12, 6) NOT NULL,
	"set_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "global_settings_setting_starts_on_pk" PRIMARY KEY("setting","starts_on"),
	CONSTRAINT "global_settings_setting" CHECK ("global_settings"."setting" in ('gst_rate', 'default_rto_pct', 'missing_cost_pct', 'predicted_weeks', 'month_settle_day'))
);
--> statement-breakpoint
CREATE TABLE "order_facts" (
	"seller_id" bigint NOT NULL,
	"order_id" text NOT NULL,
	"state" text NOT NULL,
	"order_date" date NOT NULL,
	"week_start" date NOT NULL,
	"month_start" date NOT NULL,
	"order_value" numeric(14, 2) NOT NULL,
	"awb_count" smallint NOT NULL,
	"awb_cancelled_count" smallint NOT NULL,
	"shipping_charge" numeric(14, 2) NOT NULL,
	"shipping_adjustment" numeric(14, 2) NOT NULL,
	"adjustment_is_estimated" boolean DEFAULT false NOT NULL,
	"product_cost_if_shipped" numeric(14, 2) NOT NULL,
	"product_cost" numeric(14, 2) NOT NULL,
	"fee" numeric(14, 2) NOT NULL,
	"is_predicted" boolean NOT NULL,
	"cost_is_estimated" boolean NOT NULL,
	"payment_mode" text,
	"pincode" text,
	"delivery_state" text,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_facts_seller_id_order_id_pk" PRIMARY KEY("seller_id","order_id"),
	CONSTRAINT "order_facts_state" CHECK ("order_facts"."state" in ('cancelled', 'awaiting_awb', 'awb_cancelled', 'in_transit', 'delivered', 'rto', 'lost'))
);
--> statement-breakpoint
CREATE TABLE "order_items" (
	"seller_id" bigint NOT NULL,
	"line_item_id" text NOT NULL,
	"order_id" text NOT NULL,
	"variant_id" text,
	"sku" text,
	"title" text NOT NULL,
	"quantity" integer NOT NULL,
	"selling_price" numeric(14, 2) NOT NULL,
	"discounted_price" numeric(14, 2) NOT NULL,
	"unit_cost" numeric(14, 2) NOT NULL,
	"cost_source" text NOT NULL,
	"cost_captured_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_items_seller_id_line_item_id_pk" PRIMARY KEY("seller_id","line_item_id"),
	CONSTRAINT "order_items_cost_source" CHECK ("order_items"."cost_source" in ('shopify', 'estimated')),
	CONSTRAINT "order_items_quantity" CHECK ("order_items"."quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "orders" (
	"seller_id" bigint NOT NULL,
	"order_id" text NOT NULL,
	"legacy_id" text,
	"name" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"ist_date" date GENERATED ALWAYS AS (((created_at at time zone 'Asia/Kolkata')::date)) STORED NOT NULL,
	"week_start" date GENERATED ALWAYS AS ((date_trunc('week', created_at at time zone 'Asia/Kolkata')::date)) STORED NOT NULL,
	"month_start" date GENERATED ALWAYS AS ((date_trunc('month', created_at at time zone 'Asia/Kolkata')::date)) STORED NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"is_test" boolean DEFAULT false NOT NULL,
	"order_value" numeric(14, 2) NOT NULL,
	"current_total" numeric(14, 2),
	"refunded_total" numeric(14, 2),
	"discount" numeric(14, 2),
	"shipping_charged" numeric(14, 2),
	"tax" numeric(14, 2),
	"currency" text DEFAULT 'INR' NOT NULL,
	"payment_mode" text,
	"financial_status" text,
	"pincode" text,
	"city" text,
	"state" text,
	"sales_channel" text,
	"utm" jsonb,
	"tags" text[] DEFAULT '{}' NOT NULL,
	CONSTRAINT "orders_seller_id_order_id_pk" PRIMARY KEY("seller_id","order_id")
);
--> statement-breakpoint
CREATE TABLE "pnl_monthly" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "pnl_monthly_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"seller_id" bigint NOT NULL,
	"is_predicted" boolean NOT NULL,
	"settles_on" date NOT NULL,
	"total_orders" integer NOT NULL,
	"cancelled_orders" integer NOT NULL,
	"awaiting_awb" integer NOT NULL,
	"awb_generated_orders" integer NOT NULL,
	"in_transit_orders" integer NOT NULL,
	"delivered_orders" integer NOT NULL,
	"rto_orders" integer NOT NULL,
	"lost_orders" integer NOT NULL,
	"rto_pct" numeric(9, 6) NOT NULL,
	"delivered_pct" numeric(9, 6) NOT NULL,
	"gross_revenue" bigint NOT NULL,
	"total_sales" bigint NOT NULL,
	"shipping_charge" bigint NOT NULL,
	"shipping_adjusted" bigint NOT NULL,
	"marketing_spend" bigint NOT NULL,
	"meta_spend" bigint NOT NULL,
	"google_spend" bigint NOT NULL,
	"scalerbees_fees" bigint NOT NULL,
	"net_sum_a" bigint NOT NULL,
	"product_cost_b" bigint NOT NULL,
	"net_profit" bigint NOT NULL,
	"inputs" jsonb NOT NULL,
	"in_transit_count" integer NOT NULL,
	"sync_run_id" bigint,
	"is_newest" boolean NOT NULL,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"month_start" date NOT NULL,
	"predicted_rto_pct_by_week" jsonb,
	CONSTRAINT "pnl_monthly_first_day" CHECK (extract(day from "pnl_monthly"."month_start") = 1),
	CONSTRAINT "pnl_monthly_rows_add_up" CHECK (
  "pnl_monthly"."total_orders" = "pnl_monthly"."cancelled_orders" + "pnl_monthly"."awb_generated_orders"
  and "pnl_monthly"."awb_generated_orders" = "pnl_monthly"."delivered_orders" + "pnl_monthly"."rto_orders" + "pnl_monthly"."lost_orders"
  and "pnl_monthly"."marketing_spend" = "pnl_monthly"."meta_spend" + "pnl_monthly"."google_spend"
  and "pnl_monthly"."net_sum_a" = "pnl_monthly"."total_sales" + "pnl_monthly"."shipping_charge" + "pnl_monthly"."shipping_adjusted" + "pnl_monthly"."marketing_spend" + "pnl_monthly"."scalerbees_fees"
  and "pnl_monthly"."net_profit" = "pnl_monthly"."net_sum_a" + "pnl_monthly"."product_cost_b")
);
--> statement-breakpoint
CREATE TABLE "pnl_weekly" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "pnl_weekly_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"seller_id" bigint NOT NULL,
	"is_predicted" boolean NOT NULL,
	"settles_on" date NOT NULL,
	"total_orders" integer NOT NULL,
	"cancelled_orders" integer NOT NULL,
	"awaiting_awb" integer NOT NULL,
	"awb_generated_orders" integer NOT NULL,
	"in_transit_orders" integer NOT NULL,
	"delivered_orders" integer NOT NULL,
	"rto_orders" integer NOT NULL,
	"lost_orders" integer NOT NULL,
	"rto_pct" numeric(9, 6) NOT NULL,
	"delivered_pct" numeric(9, 6) NOT NULL,
	"gross_revenue" bigint NOT NULL,
	"total_sales" bigint NOT NULL,
	"shipping_charge" bigint NOT NULL,
	"shipping_adjusted" bigint NOT NULL,
	"marketing_spend" bigint NOT NULL,
	"meta_spend" bigint NOT NULL,
	"google_spend" bigint NOT NULL,
	"scalerbees_fees" bigint NOT NULL,
	"net_sum_a" bigint NOT NULL,
	"product_cost_b" bigint NOT NULL,
	"net_profit" bigint NOT NULL,
	"inputs" jsonb NOT NULL,
	"in_transit_count" integer NOT NULL,
	"sync_run_id" bigint,
	"is_newest" boolean NOT NULL,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"week_start" date NOT NULL,
	"predicted_rto_pct" numeric(9, 6),
	CONSTRAINT "pnl_weekly_monday" CHECK (extract(isodow from "pnl_weekly"."week_start") = 1),
	CONSTRAINT "pnl_weekly_rows_add_up" CHECK (
  "pnl_weekly"."total_orders" = "pnl_weekly"."cancelled_orders" + "pnl_weekly"."awb_generated_orders"
  and "pnl_weekly"."awb_generated_orders" = "pnl_weekly"."delivered_orders" + "pnl_weekly"."rto_orders" + "pnl_weekly"."lost_orders"
  and "pnl_weekly"."marketing_spend" = "pnl_weekly"."meta_spend" + "pnl_weekly"."google_spend"
  and "pnl_weekly"."net_sum_a" = "pnl_weekly"."total_sales" + "pnl_weekly"."shipping_charge" + "pnl_weekly"."shipping_adjusted" + "pnl_weekly"."marketing_spend" + "pnl_weekly"."scalerbees_fees"
  and "pnl_weekly"."net_profit" = "pnl_weekly"."net_sum_a" + "pnl_weekly"."product_cost_b")
);
--> statement-breakpoint
CREATE TABLE "raw_ad_insights" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "raw_ad_insights_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"seller_id" bigint NOT NULL,
	"payload" jsonb NOT NULL,
	"payload_hash" text NOT NULL,
	"sync_run_id" bigint,
	"pulled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"platform" text NOT NULL,
	"account_id" text NOT NULL,
	"date" date NOT NULL,
	"api_version" text NOT NULL,
	CONSTRAINT "raw_ad_insights_platform" CHECK ("raw_ad_insights"."platform" in ('meta', 'google'))
);
--> statement-breakpoint
CREATE TABLE "raw_aishyp_ledger" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "raw_aishyp_ledger_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"seller_id" bigint NOT NULL,
	"payload" jsonb NOT NULL,
	"payload_hash" text NOT NULL,
	"sync_run_id" bigint,
	"pulled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source" text NOT NULL,
	"source_line_id" text,
	CONSTRAINT "raw_aishyp_ledger_line" UNIQUE("seller_id","payload_hash"),
	CONSTRAINT "raw_aishyp_ledger_source" CHECK ("raw_aishyp_ledger"."source" in ('feed', 'upload'))
);
--> statement-breakpoint
CREATE TABLE "raw_aishyp_tracking" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "raw_aishyp_tracking_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"seller_id" bigint NOT NULL,
	"payload" jsonb NOT NULL,
	"payload_hash" text NOT NULL,
	"sync_run_id" bigint,
	"pulled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"awb" text,
	"reference" text NOT NULL,
	"endpoint" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "raw_shopify_orders" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "raw_shopify_orders_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"seller_id" bigint NOT NULL,
	"payload" jsonb NOT NULL,
	"payload_hash" text NOT NULL,
	"sync_run_id" bigint,
	"pulled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"order_id" text NOT NULL,
	"api_version" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rto_predictions" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "rto_predictions_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"seller_id" bigint NOT NULL,
	"week_start" date NOT NULL,
	"predicted_rto_pct" numeric(9, 6) NOT NULL,
	"method" text NOT NULL,
	"inputs" jsonb NOT NULL,
	"sync_run_id" bigint,
	"calculated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rto_predictions_monday" CHECK (extract(isodow from "rto_predictions"."week_start") = 1)
);
--> statement-breakpoint
CREATE TABLE "seller_billing" (
	"seller_id" bigint PRIMARY KEY NOT NULL,
	"gst_number" text NOT NULL,
	"company_name" text NOT NULL,
	"billing_address" text NOT NULL,
	"pincode" text NOT NULL,
	"city" text NOT NULL,
	"state" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" bigint,
	CONSTRAINT "seller_billing_gst_number" CHECK (length("seller_billing"."gst_number") = 15),
	CONSTRAINT "seller_billing_pincode" CHECK ("seller_billing"."pincode" ~ '^[0-9]{6}$')
);
--> statement-breakpoint
CREATE TABLE "seller_settings" (
	"seller_id" bigint NOT NULL,
	"setting" text NOT NULL,
	"starts_on" date NOT NULL,
	"value" numeric(12, 6) NOT NULL,
	"set_at" timestamp with time zone DEFAULT now() NOT NULL,
	"set_by" bigint,
	CONSTRAINT "seller_settings_seller_id_setting_starts_on_pk" PRIMARY KEY("seller_id","setting","starts_on"),
	CONSTRAINT "seller_settings_setting" CHECK ("seller_settings"."setting" in ('flat_shipping_fee', 'commission_rate')),
	CONSTRAINT "seller_settings_value" CHECK ("seller_settings"."value" >= 0 and ("seller_settings"."setting" <> 'commission_rate' or "seller_settings"."value" < 1))
);
--> statement-breakpoint
CREATE TABLE "sellers" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sellers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"code" text NOT NULL,
	"display_name" text NOT NULL,
	"status" text DEFAULT 'live' NOT NULL,
	"went_live_on" date NOT NULL,
	"first_name" text,
	"last_name" text,
	"email" text,
	"contact_number" text,
	"whatsapp_number" text,
	"additional_login_number" text,
	"custom_domain" text,
	"description" text,
	"payment_modes" text[] DEFAULT '{}' NOT NULL,
	"profile_picture" "bytea",
	"profile_picture_type" text,
	"shopify_store" text,
	"store_created_on" date,
	"aishyp_customer_code" text,
	"time_zone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" bigint,
	CONSTRAINT "sellers_code_unique" UNIQUE("code"),
	CONSTRAINT "sellers_shopify_store_unique" UNIQUE("shopify_store"),
	CONSTRAINT "sellers_code_format" CHECK ("sellers"."code" ~ '^SB-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$'),
	CONSTRAINT "sellers_status" CHECK ("sellers"."status" in ('setup', 'live', 'closed')),
	CONSTRAINT "sellers_payment_modes" CHECK ("sellers"."payment_modes" <@ array['online', 'cod', 'partial_cod']),
	CONSTRAINT "sellers_shopify_store" CHECK ("sellers"."shopify_store" ~ '^[a-z0-9][a-z0-9-]*[.]myshopify[.]com$')
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" bigint NOT NULL,
	"view_as_seller_id" bigint,
	"keep_signed_in" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shipment_events" (
	"seller_id" bigint NOT NULL,
	"awb" text NOT NULL,
	"happened_at" timestamp with time zone NOT NULL,
	"source_status" text NOT NULL,
	"place" text,
	"raw_id" bigint,
	CONSTRAINT "shipment_events_seller_id_awb_happened_at_source_status_pk" PRIMARY KEY("seller_id","awb","happened_at","source_status")
);
--> statement-breakpoint
CREATE TABLE "shipments" (
	"seller_id" bigint NOT NULL,
	"awb" text NOT NULL,
	"order_id" text NOT NULL,
	"aishyp_uuid" text,
	"courier" text,
	"service" text,
	"created_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancelled_before_pickup" boolean DEFAULT false NOT NULL,
	"source_status" text,
	"state" text NOT NULL,
	"picked_up_at" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"rto_at" timestamp with time zone,
	"weight_kg" numeric(9, 3),
	"is_final" boolean DEFAULT false NOT NULL,
	"last_checked_at" timestamp with time zone,
	CONSTRAINT "shipments_seller_id_awb_pk" PRIMARY KEY("seller_id","awb"),
	CONSTRAINT "shipments_state" CHECK ("shipments"."state" in ('awb_cancelled', 'in_transit', 'delivered', 'rto', 'lost'))
);
--> statement-breakpoint
CREATE TABLE "shipping_ledger" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "shipping_ledger_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"seller_id" bigint NOT NULL,
	"source_line_id" text NOT NULL,
	"order_id" text,
	"awb" text,
	"type" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"posted_on" date NOT NULL,
	"description" text,
	CONSTRAINT "shipping_ledger_seller_line" UNIQUE("seller_id","source_line_id"),
	CONSTRAINT "shipping_ledger_type" CHECK ("shipping_ledger"."type" in ('fee', 'refund', 'weight_difference', 'compensation', 'other'))
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sync_runs_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"job" text NOT NULL,
	"source" text,
	"seller_id" bigint,
	"trigger" text DEFAULT 'schedule' NOT NULL,
	"started_by" bigint,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text DEFAULT 'running' NOT NULL,
	"rows_read" integer DEFAULT 0 NOT NULL,
	"rows_changed" integer DEFAULT 0 NOT NULL,
	"error" text,
	CONSTRAINT "sync_runs_trigger" CHECK ("sync_runs"."trigger" in ('schedule', 'manual', 'onboarding')),
	CONSTRAINT "sync_runs_status" CHECK ("sync_runs"."status" in ('running', 'succeeded', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "users_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"login_name" text NOT NULL,
	"role" text NOT NULL,
	"seller_id" bigint,
	"name" text NOT NULL,
	"password_hash" text,
	"password_set_at" timestamp with time zone,
	"status" text DEFAULT 'active' NOT NULL,
	"failed_attempts" smallint DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_role" CHECK ("users"."role" in ('seller', 'team', 'admin')),
	CONSTRAINT "users_status" CHECK ("users"."status" in ('active', 'locked', 'switched_off')),
	CONSTRAINT "users_seller_only_for_sellers" CHECK (("users"."role" = 'seller') = ("users"."seller_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "variant_costs" (
	"seller_id" bigint NOT NULL,
	"variant_id" text NOT NULL,
	"captured_at" timestamp with time zone NOT NULL,
	"unit_cost" numeric(14, 2),
	"currency" text DEFAULT 'INR' NOT NULL,
	CONSTRAINT "variant_costs_seller_id_variant_id_captured_at_pk" PRIMARY KEY("seller_id","variant_id","captured_at")
);
--> statement-breakpoint
ALTER TABLE "ad_accounts" ADD CONSTRAINT "ad_accounts_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ad_spend_daily" ADD CONSTRAINT "ad_spend_daily_seller_id_platform_account_id_ad_accounts_seller_id_platform_account_id_fk" FOREIGN KEY ("seller_id","platform","account_id") REFERENCES "public"."ad_accounts"("seller_id","platform","account_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aishyp_status_map" ADD CONSTRAINT "aishyp_status_map_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connections" ADD CONSTRAINT "connections_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_metrics" ADD CONSTRAINT "daily_metrics_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exports" ADD CONSTRAINT "exports_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_facts" ADD CONSTRAINT "order_facts_seller_id_order_id_orders_seller_id_order_id_fk" FOREIGN KEY ("seller_id","order_id") REFERENCES "public"."orders"("seller_id","order_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_seller_id_order_id_orders_seller_id_order_id_fk" FOREIGN KEY ("seller_id","order_id") REFERENCES "public"."orders"("seller_id","order_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pnl_monthly" ADD CONSTRAINT "pnl_monthly_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pnl_monthly" ADD CONSTRAINT "pnl_monthly_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pnl_weekly" ADD CONSTRAINT "pnl_weekly_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pnl_weekly" ADD CONSTRAINT "pnl_weekly_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_ad_insights" ADD CONSTRAINT "raw_ad_insights_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_ad_insights" ADD CONSTRAINT "raw_ad_insights_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_aishyp_ledger" ADD CONSTRAINT "raw_aishyp_ledger_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_aishyp_ledger" ADD CONSTRAINT "raw_aishyp_ledger_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_aishyp_tracking" ADD CONSTRAINT "raw_aishyp_tracking_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_aishyp_tracking" ADD CONSTRAINT "raw_aishyp_tracking_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_shopify_orders" ADD CONSTRAINT "raw_shopify_orders_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "raw_shopify_orders" ADD CONSTRAINT "raw_shopify_orders_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rto_predictions" ADD CONSTRAINT "rto_predictions_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rto_predictions" ADD CONSTRAINT "rto_predictions_sync_run_id_sync_runs_id_fk" FOREIGN KEY ("sync_run_id") REFERENCES "public"."sync_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_billing" ADD CONSTRAINT "seller_billing_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_billing" ADD CONSTRAINT "seller_billing_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_settings" ADD CONSTRAINT "seller_settings_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seller_settings" ADD CONSTRAINT "seller_settings_set_by_users_id_fk" FOREIGN KEY ("set_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sellers" ADD CONSTRAINT "sellers_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_view_as_seller_id_sellers_id_fk" FOREIGN KEY ("view_as_seller_id") REFERENCES "public"."sellers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_raw_id_raw_aishyp_tracking_id_fk" FOREIGN KEY ("raw_id") REFERENCES "public"."raw_aishyp_tracking"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_seller_id_awb_shipments_seller_id_awb_fk" FOREIGN KEY ("seller_id","awb") REFERENCES "public"."shipments"("seller_id","awb") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_seller_id_order_id_orders_seller_id_order_id_fk" FOREIGN KEY ("seller_id","order_id") REFERENCES "public"."orders"("seller_id","order_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_ledger" ADD CONSTRAINT "shipping_ledger_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shipping_ledger" ADD CONSTRAINT "shipping_ledger_seller_id_order_id_orders_seller_id_order_id_fk" FOREIGN KEY ("seller_id","order_id") REFERENCES "public"."orders"("seller_id","order_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_started_by_users_id_fk" FOREIGN KEY ("started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "variant_costs" ADD CONSTRAINT "variant_costs_seller_id_sellers_id_fk" FOREIGN KEY ("seller_id") REFERENCES "public"."sellers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ad_spend_daily_seller_date" ON "ad_spend_daily" USING btree ("seller_id","date");--> statement-breakpoint
CREATE INDEX "audit_log_seller_time" ON "audit_log" USING btree ("seller_id","happened_at");--> statement-breakpoint
CREATE INDEX "audit_log_user_time" ON "audit_log" USING btree ("user_id","happened_at");--> statement-breakpoint
CREATE INDEX "exports_seller_time" ON "exports" USING btree ("seller_id","created_at");--> statement-breakpoint
CREATE INDEX "order_facts_seller_week" ON "order_facts" USING btree ("seller_id","week_start");--> statement-breakpoint
CREATE INDEX "order_facts_seller_month" ON "order_facts" USING btree ("seller_id","month_start");--> statement-breakpoint
CREATE INDEX "order_items_seller_order" ON "order_items" USING btree ("seller_id","order_id");--> statement-breakpoint
CREATE INDEX "order_items_seller_variant" ON "order_items" USING btree ("seller_id","variant_id");--> statement-breakpoint
CREATE INDEX "orders_seller_date" ON "orders" USING btree ("seller_id","ist_date");--> statement-breakpoint
CREATE INDEX "orders_seller_week" ON "orders" USING btree ("seller_id","week_start");--> statement-breakpoint
CREATE INDEX "orders_seller_month" ON "orders" USING btree ("seller_id","month_start");--> statement-breakpoint
CREATE INDEX "orders_seller_name" ON "orders" USING btree ("seller_id","name");--> statement-breakpoint
CREATE INDEX "pnl_monthly_seller_month" ON "pnl_monthly" USING btree ("seller_id","month_start");--> statement-breakpoint
CREATE UNIQUE INDEX "pnl_monthly_one_newest" ON "pnl_monthly" USING btree ("seller_id","month_start") WHERE "pnl_monthly"."is_newest";--> statement-breakpoint
CREATE INDEX "pnl_weekly_seller_week" ON "pnl_weekly" USING btree ("seller_id","week_start");--> statement-breakpoint
CREATE UNIQUE INDEX "pnl_weekly_one_newest" ON "pnl_weekly" USING btree ("seller_id","week_start") WHERE "pnl_weekly"."is_newest";--> statement-breakpoint
CREATE INDEX "raw_ad_insights_newest" ON "raw_ad_insights" USING btree ("seller_id","platform","account_id","date","pulled_at");--> statement-breakpoint
CREATE INDEX "raw_aishyp_tracking_newest" ON "raw_aishyp_tracking" USING btree ("seller_id","reference","pulled_at");--> statement-breakpoint
CREATE INDEX "raw_aishyp_tracking_awb" ON "raw_aishyp_tracking" USING btree ("seller_id","awb","pulled_at");--> statement-breakpoint
CREATE INDEX "raw_shopify_orders_newest" ON "raw_shopify_orders" USING btree ("seller_id","order_id","pulled_at");--> statement-breakpoint
CREATE INDEX "rto_predictions_newest" ON "rto_predictions" USING btree ("seller_id","week_start","calculated_at");--> statement-breakpoint
CREATE INDEX "sessions_user" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expiry" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "shipments_seller_order" ON "shipments" USING btree ("seller_id","order_id");--> statement-breakpoint
CREATE INDEX "shipments_seller_open" ON "shipments" USING btree ("seller_id") WHERE not "shipments"."is_final";--> statement-breakpoint
CREATE INDEX "shipping_ledger_seller_order" ON "shipping_ledger" USING btree ("seller_id","order_id");--> statement-breakpoint
CREATE INDEX "sync_runs_seller_job" ON "sync_runs" USING btree ("seller_id","job","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "users_login_name_key" ON "users" USING btree (lower("login_name"));--> statement-breakpoint
CREATE UNIQUE INDEX "users_one_login_per_seller" ON "users" USING btree ("seller_id");