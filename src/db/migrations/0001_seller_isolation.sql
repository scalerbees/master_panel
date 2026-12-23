-- Keeps one seller's rows apart from another's inside the database itself (B05).
--
-- panel_seller: every page a seller sees, also when the team opens it in view-as.
-- panel_job:    the scheduled jobs, working on one seller at a time.
-- Both see only the rows of the seller set for the current transaction. With no seller set they see
-- nothing. src/data/seller-scope.ts is the one place that switches to them.

DO $$
BEGIN
  -- Roles belong to the whole server, so another database on it may have made them already.
  BEGIN CREATE ROLE panel_seller NOLOGIN NOBYPASSRLS; EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; END;
  BEGIN CREATE ROLE panel_job NOLOGIN NOBYPASSRLS; EXCEPTION WHEN duplicate_object OR unique_violation THEN NULL; END;
  IF NOT pg_has_role(current_user, 'panel_seller', 'SET') THEN
    EXECUTE format('GRANT panel_seller TO %I WITH SET TRUE, INHERIT FALSE', current_user);
  END IF;
  IF NOT pg_has_role(current_user, 'panel_job', 'SET') THEN
    EXECUTE format('GRANT panel_job TO %I WITH SET TRUE, INHERIT FALSE', current_user);
  END IF;
END $$;
--> statement-breakpoint
CREATE FUNCTION current_seller_id() RETURNS bigint
  LANGUAGE sql STABLE
  RETURN nullif(current_setting('app.seller_id', true), '')::bigint;
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.column_name = 'seller_id'
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY one_seller ON %I TO panel_seller, panel_job
         USING (seller_id = current_seller_id()) WITH CHECK (seller_id = current_seller_id())', t);
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE sellers ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY one_seller ON sellers TO panel_seller, panel_job
  USING (id = current_seller_id()) WITH CHECK (id = current_seller_id());
--> statement-breakpoint
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint

-- What a seller's pages may read: results only. No billing, rates, logins, keys or source rows (B06, B18).
GRANT SELECT ON order_facts, daily_metrics, pnl_weekly, pnl_monthly, rto_predictions TO panel_seller;
--> statement-breakpoint
GRANT SELECT (id, code, display_name, status, went_live_on, profile_picture, profile_picture_type)
  ON sellers TO panel_seller;
--> statement-breakpoint
GRANT SELECT (id, job, source, seller_id, started_at, finished_at, status) ON sync_runs TO panel_seller;
--> statement-breakpoint
GRANT INSERT ON exports, audit_log TO panel_seller;
--> statement-breakpoint

-- What a job may do. Raw rows can be added, never changed (section 11). Jobs do not touch logins or billing.
GRANT SELECT, INSERT ON raw_shopify_orders, raw_aishyp_tracking, raw_aishyp_ledger, raw_ad_insights TO panel_job;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON orders, order_items, shipments, shipping_ledger, ad_spend_daily, ad_accounts, sync_runs
  TO panel_job;
--> statement-breakpoint
GRANT SELECT, INSERT ON variant_costs, shipment_events, rto_predictions TO panel_job;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON order_facts, daily_metrics TO panel_job;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON pnl_weekly, pnl_monthly TO panel_job;
--> statement-breakpoint
GRANT SELECT, UPDATE ON connections TO panel_job;
--> statement-breakpoint
GRANT SELECT ON sellers, seller_settings, global_settings, aishyp_status_map TO panel_job;
--> statement-breakpoint

-- The unit cost is saved once and never overwritten (B09).
CREATE FUNCTION keep_saved_cost() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.unit_cost, NEW.cost_source) IS DISTINCT FROM (OLD.unit_cost, OLD.cost_source) THEN
    RAISE EXCEPTION 'The saved unit cost of an order item cannot be changed (B09).';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER order_items_keep_saved_cost BEFORE UPDATE ON order_items
  FOR EACH ROW EXECUTE FUNCTION keep_saved_cost();
--> statement-breakpoint

-- The values of SPEC.md section 13 that are the same for every seller.
INSERT INTO global_settings (setting, starts_on, value) VALUES
  ('gst_rate', '2000-01-01', 0.18),
  ('default_rto_pct', '2000-01-01', 0.35),
  ('missing_cost_pct', '2000-01-01', 0.25),
  ('predicted_weeks', '2000-01-01', 2),
  ('month_settle_day', '2000-01-01', 10);
