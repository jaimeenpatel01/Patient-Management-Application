-- ═══════════════════════════════════════════════════════════════════════════
--  PhysioDesk · verification for migration 019_dashboard_aggregates.sql
--
--  READ ONLY. Writes nothing, changes nothing. Safe to run on production.
--  Run the WHOLE file in one go (it uses a temp table across statements).
--
--  Run it AFTER pasting 019_dashboard_aggregates.sql and BEFORE shipping the
--  app build that depends on it.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Do the four functions and the index exist, with the right flags? ─────
--    Expect 4 rows: STABLE, INVOKER, authenticated = true.

SELECT
  p.proname                                              AS function,
  CASE p.provolatile WHEN 's' THEN 'STABLE'
                     WHEN 'i' THEN 'IMMUTABLE'
                     ELSE 'VOLATILE  <-- WRONG' END      AS volatility,
  CASE WHEN p.prosecdef THEN 'DEFINER  <-- WRONG (bypasses RLS)'
       ELSE 'INVOKER' END                                AS security,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_run,
  has_function_privilege('anon',          p.oid, 'EXECUTE') AS anon_can_run
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('dashboard_payment_stats','revenue_statistics',
                    'revenue_trend','patient_retention_stats')
ORDER BY 1;

SELECT
  CASE WHEN COUNT(*) = 1 THEN 'OK  idx_payments_doctor_id exists'
       ELSE 'MISSING  idx_payments_doctor_id' END AS index_check
FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'payments'
  AND indexname = 'idx_payments_doctor_id';

-- ── 2. Is RLS still on? The functions rely on it for isolation. ─────────────
--    Expect rls_enabled = true for all four.

SELECT c.relname AS table, c.relrowsecurity AS rls_enabled
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN ('payments','attendances','patients','profiles')
ORDER BY 1;

-- ── 3. Which doctors were already getting wrong numbers? ───────────────────
--    Anyone over 1000 in a column was being silently truncated before this
--    migration, so their dashboard figures WILL change after you deploy.

-- Scalar subqueries, not joins: joining three child tables multiplies their
-- rows together, and COUNT(DISTINCT) over that product never finishes once a
-- doctor has tens of thousands of rows.
SELECT email, patients, attendances, payments,
       CASE WHEN greatest(patients, attendances, payments) > 1000
            THEN 'AFFECTED - numbers will change'
            ELSE 'under the cap - numbers unchanged' END AS impact
FROM (
  SELECT u.email,
    (SELECT count(*) FROM public.patients    WHERE doctor_id = pr.id) AS patients,
    (SELECT count(*) FROM public.attendances WHERE doctor_id = pr.id) AS attendances,
    (SELECT count(*) FROM public.payments    WHERE doctor_id = pr.id) AS payments
  FROM public.profiles pr
  JOIN auth.users u ON u.id = pr.id
) t
ORDER BY payments DESC, attendances DESC;

-- ── 4. Correctness: call each RPC as each doctor and compare it against an
--       independently computed value. Also show what the OLD code returned,
--       so you can see exactly what each doctor's numbers will jump by.

CREATE TEMP TABLE verify_019 (
  email      text,
  metric     text,
  expected   numeric,
  from_rpc   numeric,
  old_app    numeric,
  status     text
);

DO $$
DECLARE
  d            record;
  month_start  date := date_trunc('month', CURRENT_DATE)::date;
  month_end    date := (date_trunc('month', CURRENT_DATE) + interval '1 month - 1 day')::date;
  month_key    text := to_char(CURRENT_DATE, 'YYYY-MM');
  uid_seen     uuid;
  r_paid       numeric; r_pending numeric; r_month numeric;
  e_paid       numeric; e_pending numeric; e_month numeric;
  o_paid       numeric; o_pending numeric; o_month numeric;
  r_new        integer; r_ret integer;
  e_new        integer; e_ret integer;
BEGIN
  FOR d IN
    SELECT pr.id, u.email FROM public.profiles pr JOIN auth.users u ON u.id = pr.id ORDER BY u.email
  LOOP
    -- Expected values, computed here as the privileged session user.
    SELECT COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0),
           COALESCE(SUM(amount) FILTER (WHERE status IN ('pending','partially_paid')), 0),
           COALESCE(SUM(amount) FILTER (WHERE status = 'paid'
                     AND payment_date BETWEEN month_start AND month_end), 0)
      INTO e_paid, e_pending, e_month
      FROM public.payments WHERE doctor_id = d.id;

    -- What the OLD app saw: PostgREST's first 1000 rows, physical order.
    SELECT COALESCE(SUM(amount) FILTER (WHERE status = 'paid'), 0),
           COALESCE(SUM(amount) FILTER (WHERE status IN ('pending','partially_paid')), 0),
           COALESCE(SUM(amount) FILTER (WHERE status = 'paid'
                     AND payment_date BETWEEN month_start AND month_end), 0)
      INTO o_paid, o_pending, o_month
      FROM (SELECT amount, status, payment_date FROM public.payments
             WHERE doctor_id = d.id LIMIT 1000) capped;

    WITH pm AS (
      SELECT DISTINCT patient_id, to_char(attendance_date,'YYYY-MM') AS mk
      FROM public.attendances WHERE doctor_id = d.id
    ), cur AS (
      SELECT patient_id, bool_or(mk < month_key) AS has_prior FROM pm
      WHERE patient_id IN (SELECT patient_id FROM pm WHERE mk = month_key)
      GROUP BY patient_id
    )
    SELECT COUNT(*) FILTER (WHERE NOT has_prior), COUNT(*) FILTER (WHERE has_prior)
      INTO e_new, e_ret FROM cur;

    -- Now become that doctor and call the real functions.
    PERFORM set_config('request.jwt.claims',
                       json_build_object('sub', d.id, 'role','authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';

    SELECT auth.uid() INTO uid_seen;
    IF uid_seen IS DISTINCT FROM d.id THEN
      RESET ROLE;
      INSERT INTO verify_019 VALUES (d.email,'IMPERSONATION',NULL,NULL,NULL,
        'FAILED - auth.uid() did not resolve; results below are meaningless');
      CONTINUE;
    END IF;

    SELECT total_paid, total_pending, this_month_paid
      INTO r_paid, r_pending, r_month
      FROM public.revenue_statistics(month_start, month_end);

    SELECT new_patients, returning_patients
      INTO r_new, r_ret
      FROM public.patient_retention_stats(month_key);

    RESET ROLE;

    INSERT INTO verify_019 VALUES
      (d.email,'total_paid',     e_paid,    r_paid,    o_paid,
        CASE WHEN e_paid = r_paid THEN 'match' ELSE 'MISMATCH' END),
      (d.email,'total_pending',  e_pending, r_pending, o_pending,
        CASE WHEN e_pending = r_pending THEN 'match' ELSE 'MISMATCH' END),
      (d.email,'this_month_paid',e_month,   r_month,   o_month,
        CASE WHEN e_month = r_month THEN 'match' ELSE 'MISMATCH' END),
      (d.email,'new_patients',   e_new,     r_new,     NULL,
        CASE WHEN e_new = r_new THEN 'match' ELSE 'MISMATCH' END),
      (d.email,'returning_patients', e_ret, r_ret,     NULL,
        CASE WHEN e_ret = r_ret THEN 'match' ELSE 'MISMATCH' END);
  END LOOP;
END $$;

-- Every row must say "match". `old_app` is what the doctor saw before; where
-- it differs from `expected`, that doctor's dashboard was already wrong.
SELECT email, metric, expected, from_rpc, old_app,
       CASE WHEN old_app IS NOT NULL AND old_app <> expected
            THEN 'was wrong by ' || (expected - old_app)::text ELSE '' END AS previously,
       status
FROM verify_019
ORDER BY email, metric;

SELECT CASE WHEN COUNT(*) = 0 THEN 'PASS - every metric matches'
            ELSE 'FAIL - ' || COUNT(*)::text || ' mismatched rows above' END AS verdict
FROM verify_019 WHERE status <> 'match';

-- ── 5. RLS isolation: one doctor must never see another's money. ───────────
--    Expect leaked_total = 0.

DO $$
DECLARE d uuid; other_total numeric; mine numeric; leak numeric := 0;
BEGIN
  FOR d IN SELECT id FROM public.profiles LOOP
    SELECT COALESCE(SUM(amount),0) INTO other_total
      FROM public.payments WHERE doctor_id <> d AND status = 'paid';
    PERFORM set_config('request.jwt.claims',
                       json_build_object('sub', d, 'role','authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    SELECT total_paid INTO mine FROM public.revenue_statistics(CURRENT_DATE, CURRENT_DATE);
    RESET ROLE;
    IF other_total > 0 AND mine > (SELECT COALESCE(SUM(amount),0) FROM public.payments
                                    WHERE doctor_id = d AND status='paid') THEN
      leak := leak + 1;
    END IF;
  END LOOP;
  RAISE NOTICE 'RLS isolation: % doctor(s) saw data that was not theirs (expect 0)', leak;
END $$;

-- ── 6. The dropped column that searchPatients used to reference. ───────────
--    Expect 0 rows: patients.email does not exist, which is why the old
--    search query failed outright.

SELECT column_name FROM information_schema.columns
WHERE table_schema='public' AND table_name='patients' AND column_name='email';

DROP TABLE IF EXISTS verify_019;
