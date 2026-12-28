-- Dashboard and revenue aggregates computed in SQL.
--
-- These replace client-side aggregation over unpaginated SELECTs. PostgREST
-- caps any response at `db-max-rows` (1000 by default), silently and without
-- an error, and an unordered SELECT returns rows in physical order — so the
-- rows dropped were the newest ones. Past 1000 payments the dashboard totals
-- quietly stopped counting recent money.
--
-- Each function returns a single row, so the cap cannot apply. Date ranges are
-- passed in by the caller because the windows are relative to the *device's*
-- local day, which the server does not know.
--
-- All functions are SECURITY INVOKER (the default), so row-level security
-- still applies; the explicit doctor_id predicate is there for the indexes.

-- `payments` filters by doctor_id on every read but never had an index for it.
CREATE INDEX IF NOT EXISTS idx_payments_doctor_id ON public.payments (doctor_id);

-- ─── Dashboard payment stats for one date window ─────────────────────────────
-- Mirrors the previous JS: a paid payment counts when either its payment_date
-- or its (UTC) created_at date falls in the window; pending and partially_paid
-- count on created_at only.

CREATE OR REPLACE FUNCTION public.dashboard_payment_stats(
  p_start date,
  p_end date
)
RETURNS TABLE (collected numeric, pending numeric, payment_patients integer)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH scoped AS (
    SELECT
      amount,
      status,
      patient_id,
      payment_date,
      (created_at AT TIME ZONE 'UTC')::date AS created_date
    FROM public.payments
    WHERE doctor_id = auth.uid()
  ),
  classified AS (
    SELECT
      amount,
      patient_id,
      status = 'paid'
        AND (
          (payment_date IS NOT NULL AND payment_date BETWEEN p_start AND p_end)
          OR created_date BETWEEN p_start AND p_end
        ) AS is_collected,
      status IN ('pending', 'partially_paid')
        AND created_date BETWEEN p_start AND p_end AS is_pending
    FROM scoped
  )
  SELECT
    COALESCE(SUM(amount) FILTER (WHERE is_collected), 0)::numeric,
    COALESCE(SUM(amount) FILTER (WHERE is_pending), 0)::numeric,
    COUNT(DISTINCT patient_id) FILTER (WHERE is_collected OR is_pending)::integer
  FROM classified;
$$;

-- ─── Lifetime revenue statistics ─────────────────────────────────────────────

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
    COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0)::numeric,
    COALESCE(SUM(amount) FILTER (WHERE status IN ('pending', 'partially_paid')), 0)::numeric,
    COALESCE(SUM(amount) FILTER (
      WHERE status = 'paid'
        AND payment_date IS NOT NULL
        AND payment_date BETWEEN p_month_start AND p_month_end
    ), 0)::numeric
  FROM public.payments
  WHERE doctor_id = auth.uid();
$$;

-- ─── Monthly paid revenue from p_start onwards ───────────────────────────────
-- Returns only months that have revenue; the client fills the empty buckets so
-- the chart's month labels stay in the device's locale.

CREATE OR REPLACE FUNCTION public.revenue_trend(p_start date)
RETURNS TABLE (month_key text, total numeric)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT
    to_char(COALESCE(payment_date, (created_at AT TIME ZONE 'UTC')::date), 'YYYY-MM') AS month_key,
    COALESCE(SUM(amount), 0)::numeric AS total
  FROM public.payments
  WHERE doctor_id = auth.uid()
    AND status = 'paid'
    AND COALESCE(payment_date, (created_at AT TIME ZONE 'UTC')::date) >= p_start
  GROUP BY 1
  ORDER BY 1;
$$;

-- ─── New vs returning patients for one month ─────────────────────────────────
-- A patient seen this month is "returning" if they were also seen in any
-- earlier month, otherwise "new".

CREATE OR REPLACE FUNCTION public.patient_retention_stats(p_month_key text)
RETURNS TABLE (new_patients integer, returning_patients integer)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH patient_months AS (
    SELECT DISTINCT patient_id, to_char(attendance_date, 'YYYY-MM') AS month_key
    FROM public.attendances
    WHERE doctor_id = auth.uid()
  ),
  seen_this_month AS (
    SELECT
      patient_id,
      bool_or(month_key < p_month_key) AS has_prior
    FROM patient_months
    WHERE patient_id IN (
      SELECT patient_id FROM patient_months WHERE month_key = p_month_key
    )
    GROUP BY patient_id
  )
  SELECT
    COUNT(*) FILTER (WHERE NOT has_prior)::integer,
    COUNT(*) FILTER (WHERE has_prior)::integer
  FROM seen_this_month;
$$;

GRANT EXECUTE ON FUNCTION public.dashboard_payment_stats(date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revenue_statistics(date, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revenue_trend(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.patient_retention_stats(text) TO authenticated;
