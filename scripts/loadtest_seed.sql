-- ═══════════════════════════════════════════════════════════════════════════
--  PhysioDesk · load-test seed            (paste into the Supabase SQL editor)
--
--  ⚠ WRITES DATA. Use your LOCAL stack, or a throwaway test account you
--    created through the app. Never a real doctor's account.
--
--  It refuses to run if the target account holds any row this script did not
--  create, so a mistyped UUID cannot pollute a real practice.
--
--  Creates, for one doctor:
--      1,200 patients      (clears the 1000-row cap on the Patients tab)
--     25,000 attendances   (spread over ~7 years)
--     25,000 payments      (spread over ~4 years, mixed statuses)
--
--  Everything is tagged notes = 'LOADTEST'. Teardown is at the bottom.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  -- ►►►  PASTE THE TARGET DOCTOR'S UUID HERE  ◄◄◄
  --      SELECT id, email FROM auth.users ORDER BY created_at;
  d          uuid := '00000000-0000-0000-0000-000000000000';

  real_rows  integer;
  started    timestamptz := clock_timestamp();
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = d) THEN
    RAISE EXCEPTION 'No profile for %. Sign that account up through the app first.', d;
  END IF;

  -- Safety rail: refuse to touch an account that holds anything real.
  SELECT (SELECT count(*) FROM public.patients
            WHERE doctor_id = d AND coalesce(notes,'') <> 'LOADTEST')
       + (SELECT count(*) FROM public.payments
            WHERE doctor_id = d AND coalesce(notes,'') <> 'LOADTEST')
       + (SELECT count(*) FROM public.attendances
            WHERE doctor_id = d AND coalesce(notes,'') <> 'LOADTEST')
    INTO real_rows;

  IF real_rows > 0 THEN
    RAISE EXCEPTION
      'Refusing to seed: account % already holds % row(s) this script did not create. Use a throwaway account.',
      d, real_rows;
  END IF;

  -- ── 1,200 patients ──────────────────────────────────────────────────────
  INSERT INTO public.patients (doctor_id, full_name, phone, age, gender, visit_type, is_active, notes)
  SELECT d,
         'LT ' || to_char(g, 'FM0000') || ' ' ||
           (ARRAY['Sharma','Patel','Iyer','Khan','Reddy','Nair','Bose','Gupta'])[1 + (g % 8)],
         '9' || lpad((100000000 + g)::text, 9, '0'),
         20 + (g % 60),
         (ARRAY['male','female'])[1 + (g % 2)],
         (ARRAY['Home','Hospital','Doctor''s Home'])[1 + (g % 3)],
         (g % 10) <> 0,                      -- ~10% inactive
         'LOADTEST'
  FROM generate_series(1, 1200) g;

  -- ── 25,000 attendances ──────────────────────────────────────────────────
  INSERT INTO public.attendances (doctor_id, patient_id, attendance_date, attendance_time, notes)
  WITH pats AS (
    SELECT id, (row_number() OVER (ORDER BY id)) - 1 AS rn
    FROM public.patients WHERE doctor_id = d AND notes = 'LOADTEST'
  )
  SELECT d, pats.id,
         CURRENT_DATE - ((g * 7) % 2500),
         make_time(8 + (g % 10), (g * 7) % 60, 0),
         'LOADTEST'
  FROM generate_series(1, 25000) g
  JOIN pats ON pats.rn = g % 1200;

  -- ── 25,000 payments ─────────────────────────────────────────────────────
  --  amount is the bill, amount_paid what was collected (migration 020). A
  --  'paid' row must pay in full and a 'pending' one nothing, or the doctor
  --  sees earnings of zero against the whole book as outstanding.
  INSERT INTO public.payments (doctor_id, patient_id, amount, amount_paid, payment_type,
                               payment_method, status, payment_date, notes, created_at)
  WITH pats AS (
    SELECT id, (row_number() OVER (ORDER BY id)) - 1 AS rn
    FROM public.patients WHERE doctor_id = d AND notes = 'LOADTEST'
  ), rows AS (
    SELECT pats.id AS patient_id,
           (300 + (g % 30) * 50)::numeric AS amount,
           (ARRAY['consultation','physiotherapy_session','package','other'])[1 + (g % 4)] AS payment_type,
           (ARRAY['cash','upi','card','bank_transfer'])[1 + (g % 4)] AS payment_method,
           (ARRAY['paid','paid','paid','paid','pending','partially_paid'])[1 + (g % 6)] AS status,
           CURRENT_DATE - ((g * 3) % 1460) AS payment_date
    FROM generate_series(1, 25000) g
    JOIN pats ON pats.rn = g % 1200
  )
  SELECT d, patient_id, amount,
         CASE status
           WHEN 'paid'           THEN amount
           WHEN 'partially_paid' THEN round(amount * 0.5, 2)
           ELSE 0
         END,
         payment_type, payment_method, status, payment_date,
         'LOADTEST',
         payment_date::timestamptz
  FROM rows;

  RAISE NOTICE 'Seeded in %', clock_timestamp() - started;
END $$;

-- What now exists, and what it costs on disk.
SELECT
  (SELECT count(*) FROM public.patients    WHERE notes = 'LOADTEST') AS patients,
  (SELECT count(*) FROM public.attendances WHERE notes = 'LOADTEST') AS attendances,
  (SELECT count(*) FROM public.payments    WHERE notes = 'LOADTEST') AS payments,
  pg_size_pretty(pg_total_relation_size('public.payments'))          AS payments_table,
  pg_size_pretty(pg_database_size(current_database()))               AS database_total;

-- ═══════════════════════════════════════════════════════════════════════════
--  TEARDOWN — uncomment and run when finished. Scoped by the tag, so it can
--  only ever remove rows this script created.
-- ═══════════════════════════════════════════════════════════════════════════
-- DELETE FROM public.payments    WHERE notes = 'LOADTEST';
-- DELETE FROM public.attendances WHERE notes = 'LOADTEST';
-- DELETE FROM public.patients    WHERE notes = 'LOADTEST';
