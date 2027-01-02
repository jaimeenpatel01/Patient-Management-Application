-- Partial payments, and one definition of "earnings".
--
-- Before this migration `payments` recorded only `amount` (the full bill), so
-- a patient who owed 1000 and handed over 500 left no record of the 500: the
-- whole 1000 sat in outstanding and nothing reached earnings. `amount_paid`
-- closes that gap.
--
--   status           amount   amount_paid
--   paid              1000       1000
--   partially_paid    1000        500
--   pending           1000          0
--
-- Every money figure in the app now derives from those two columns alone,
-- with no branching on status:
--
--   earnings    = SUM(amount_paid)
--   outstanding = SUM(amount - amount_paid)
--
-- so earnings + outstanding = total billed, and the month figure is always a
-- subset of the lifetime one. Previously the dashboard used a rolling 30-day
-- window while the payments screen used the calendar month, and the two
-- counted a paid row by different dates, so neither guarantee held.
--
-- The file also rewrites the read path to match: `revenue_statistics` (the
-- payments screen), `revenue_trend` (reports) and a new `dashboard_summary`
-- that collapses the dashboard's three requests per focus into one.

-- ─── amount_paid ─────────────────────────────────────────────────────────────

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS amount_paid DECIMAL(10,2) NOT NULL DEFAULT 0;

-- Backfill. 'paid' rows are fully collected; everything else gets 0.
--
-- That leaves existing 'partially_paid' rows understated, because the amount
-- actually collected was never recorded anywhere and cannot be recovered. 0 is
-- the deliberate choice: it is what those rows already contributed to earnings
-- before this migration, so no displayed total shifts. The doctor can correct
-- them by editing the payment.
UPDATE public.payments SET amount_paid = amount WHERE status = 'paid';
UPDATE public.payments SET amount_paid = 0 WHERE status <> 'paid';

-- Added after the backfill so existing rows cannot fail it.
ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_amount_paid_range;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_amount_paid_range
  CHECK (amount_paid >= 0 AND amount_paid <= amount);

-- ─── Drop the unused payment statuses ────────────────────────────────────────
-- 'cancelled' and 'refunded' were never offered by the payment form
-- (PAYMENT_STATUSES in src/constants/options.ts lists only the three below) and
-- production held no rows with either value. Removing them keeps the money
-- rules above free of status exclusions.

ALTER TABLE public.payments
  DROP CONSTRAINT IF EXISTS payments_status_check;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_status_check
  CHECK (status IN ('paid', 'pending', 'partially_paid'));

-- ─── Revenue statistics ──────────────────────────────────────────────────────
-- One row, so PostgREST's db-max-rows cap cannot apply. Both the payments
-- screen and the dashboard read this function, so they cannot drift apart.
--
-- The month window is passed in because it is relative to the *device's* local
-- day. COALESCE(payment_date, created_at) keeps a row with no payment_date --
-- only possible for data not created by the app, which always writes one --
-- from counting in the lifetime total while missing from every month.

CREATE OR REPLACE FUNCTION public.revenue_statistics(
  p_month_start date,
  p_month_end date
)
RETURNS TABLE (total_paid numeric, total_pending numeric, this_month_paid numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    COALESCE(SUM(amount_paid), 0)::numeric,
    COALESCE(SUM(amount - amount_paid), 0)::numeric,
    COALESCE(SUM(amount_paid) FILTER (
      WHERE COALESCE(payment_date, (created_at AT TIME ZONE 'UTC')::date)
            BETWEEN p_month_start AND p_month_end
    ), 0)::numeric
  FROM public.payments
  WHERE doctor_id = auth.uid();
$$;

-- ─── Revenue trend ───────────────────────────────────────────────────────────
-- Sums amount_paid so the reports chart agrees with the two screens; a partial
-- payment now contributes the collected part to its month rather than nothing.

CREATE OR REPLACE FUNCTION public.revenue_trend(p_start date)
RETURNS TABLE (month_key text, total numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    to_char(COALESCE(payment_date, (created_at AT TIME ZONE 'UTC')::date), 'YYYY-MM') AS month_key,
    COALESCE(SUM(amount_paid), 0)::numeric AS total
  FROM public.payments
  WHERE doctor_id = auth.uid()
    AND amount_paid > 0
    AND COALESCE(payment_date, (created_at AT TIME ZONE 'UTC')::date) >= p_start
  GROUP BY 1
  ORDER BY 1;
$$;


-- ─── Dashboard summary ───────────────────────────────────────────────────────
-- One request for the whole dashboard screen.
--
-- The dashboard fired three round trips on every focus: two `count=exact` head
-- queries against `patients` and one `revenue_statistics` call. All four are
-- numbers the doctor sees side by side, so they are now one row from one
-- function — and the patient counts share a single scan instead of two.
--
-- The money figures use the same rules as `revenue_statistics` above; the two
-- functions must keep those definitions in step, along with
-- src/lib/paymentTotals.ts, which implements them for offline.
--
-- The payments screen still calls `revenue_statistics`, because it also needs
-- the month figure and does not need the patient counts.

CREATE OR REPLACE FUNCTION public.dashboard_summary()
RETURNS TABLE (
  active_patients integer,
  total_patients integer,
  total_earnings numeric,
  outstanding numeric
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    (SELECT COUNT(*) FILTER (WHERE is_active)::integer FROM public.patients WHERE doctor_id = auth.uid()),
    (SELECT COUNT(*)::integer FROM public.patients WHERE doctor_id = auth.uid()),
    (SELECT COALESCE(SUM(amount_paid), 0)::numeric FROM public.payments WHERE doctor_id = auth.uid()),
    (SELECT COALESCE(SUM(amount - amount_paid), 0)::numeric FROM public.payments WHERE doctor_id = auth.uid());
$$;

-- ─── Retire the dashboard's rolling windows ──────────────────────────────────
-- The dashboard asked for daily, weekly and monthly windows and rendered only
-- the monthly one. It now reads revenue_statistics like the payments screen.
--
-- `dashboard_payment_stats` is therefore dead to this version of the app — but
-- it is NOT dead to the version already on people's phones. 2.5.1 calls it on
-- every dashboard focus and rethrows the error, so dropping it here would take
-- out the dashboard of every user who has not yet updated.
--
-- That matters because of the order these have to be applied in. The migration
-- has to reach production *before* the build that needs `dashboard_summary`
-- and `amount_paid`, which means there is necessarily a window where the new
-- schema is serving the old app. Keeping this function alive is what makes
-- that window safe, and it costs nothing: 019 still defines it, nothing in
-- this file changes what it returns.
--
--   DROP FUNCTION IF EXISTS public.dashboard_payment_stats(date, date);
--
-- Drop it in a later migration once the 2.5.1 installs have drained — the
-- admin portal's App update tab reports who is still on an old version.
--
-- Note `revenue_trend` above cannot be preserved the same way: both versions
-- of the app call it under the same name and signature, so 2.5.1's reports
-- screen will pick up the new earnings definition (SUM(amount_paid) rather
-- than SUM(amount)) as soon as this runs. Fully-paid rows are backfilled to
-- amount_paid = amount and so are unchanged; only 'partially_paid' rows move,
-- and they move toward the definition the app is adopting anyway.
