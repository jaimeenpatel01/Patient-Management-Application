-- ═══════════════════════════════════════════════════════════════════════════
--  PhysioDesk · demo-account seed         (paste into the Supabase SQL editor)
--
--  ⚠ WRITES DATA. Point this at the App Store review / TestFlight demo
--    account only — never a real doctor's account.
--
--  It refuses to run if the target account holds any row this script did not
--  create, so a mistyped UUID cannot pollute a real practice.
--
--  Creates, for one doctor:
--      10 patients     (real Indian names, mixed gender/age/visit type)
--      ~15 attendances  (past visits, so patient histories aren't empty)
--      10 appointments  (one upcoming per patient, so the tab isn't empty)
--      10 payments      (mixed status, so Payments/Reports have numbers)
--
--  Everything is tagged notes = 'DEMO_SEED'. Teardown is at the bottom.
-- ═══════════════════════════════════════════════════════════════════════════

DO $$
DECLARE
  -- ►►►  PASTE THE TARGET DOCTOR'S UUID HERE  ◄◄◄
  --      SELECT id, email FROM auth.users ORDER BY created_at;
  d          uuid := '00000000-0000-0000-0000-000000000000';

  real_rows  integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = d) THEN
    RAISE EXCEPTION 'No profile for %. Sign that account up through the app first.', d;
  END IF;

  -- Safety rail: refuse to touch an account that holds anything real.
  SELECT (SELECT count(*) FROM public.patients
            WHERE doctor_id = d AND coalesce(notes,'') <> 'DEMO_SEED')
       + (SELECT count(*) FROM public.payments
            WHERE doctor_id = d AND coalesce(notes,'') <> 'DEMO_SEED')
       + (SELECT count(*) FROM public.attendances
            WHERE doctor_id = d AND coalesce(notes,'') <> 'DEMO_SEED')
       + (SELECT count(*) FROM public.appointments
            WHERE doctor_id = d AND coalesce(notes,'') <> 'DEMO_SEED')
    INTO real_rows;

  IF real_rows > 0 THEN
    RAISE EXCEPTION 'Account % already holds % row(s) this script did not create. Refusing to seed a non-empty account.', d, real_rows;
  END IF;

  -- ── 10 patients ───────────────────────────────────────────────────────────
  INSERT INTO public.patients
    (doctor_id, full_name, phone, age, gender, address, visit_type, notes)
  VALUES
    (d, 'Aarav Sharma',    '9810023456', 34, 'male',   'Hauz Khas, New Delhi',                 'Home',             'DEMO_SEED'),
    (d, 'Priya Nair',      '9847034567', 29, 'female', 'Panampilly Nagar, Kochi',              'Hospital',         'DEMO_SEED'),
    (d, 'Rohan Mehta',     '9821045678', 52, 'male',   'Andheri West, Mumbai',                 'Home',             'DEMO_SEED'),
    (d, 'Ananya Iyer',     '9840056789', 41, 'female', 'T. Nagar, Chennai',                    'Doctor''s Home',   'DEMO_SEED'),
    (d, 'Vikram Singh',    '9829067890', 60, 'male',   'Malviya Nagar, Jaipur',                'Home',             'DEMO_SEED'),
    (d, 'Sneha Reddy',     '9848078901', 25, 'female', 'Jubilee Hills, Hyderabad',             'Hospital',         'DEMO_SEED'),
    (d, 'Arjun Kulkarni',  '9822089012', 47, 'male',   'Kothrud, Pune',                        'Home',             'DEMO_SEED'),
    (d, 'Kavya Menon',     '9845090123', 38, 'female', 'Indiranagar, Bangalore',               'Doctor''s Home',   'DEMO_SEED'),
    (d, 'Rajesh Gupta',    '9839001234', 65, 'male',   'Gomti Nagar, Lucknow',                 'Home',             'DEMO_SEED'),
    (d, 'Meera Pillai',    '9846012345', 31, 'female', 'Kowdiar, Thiruvananthapuram',          'Hospital',         'DEMO_SEED');

  -- ── ~15 past attendances, 1-2 per patient ────────────────────────────────
  INSERT INTO public.attendances (doctor_id, patient_id, attendance_date, attendance_time, notes)
  SELECT d, p.id,
         CURRENT_DATE - ((7 * v.visit_offset) + (p.rn * 2))::integer,
         (TIME '09:00' + (p.rn || ' hours')::interval)::time,
         'DEMO_SEED'
  FROM (SELECT id, row_number() OVER (ORDER BY created_at) AS rn
          FROM public.patients WHERE doctor_id = d AND notes = 'DEMO_SEED') p
  CROSS JOIN (VALUES (1), (3)) AS v(visit_offset)
  WHERE NOT (p.rn % 2 = 0 AND v.visit_offset = 3); -- every patient gets 1 visit, half get 2

  -- ── 10 appointments, one upcoming per patient ────────────────────────────
  -- A matching one-off series is required first (series_id is NOT NULL).
  WITH new_series AS (
    INSERT INTO public.appointment_series
      (doctor_id, patient_id, start_date, start_time, frequency, end_type, occurrences_count, status, notes)
    SELECT d, p.id, CURRENT_DATE + p.rn::integer, TIME '10:00' + (p.rn || ' hours')::interval,
           'one_off', 'occurrences', 1, 'active', 'DEMO_SEED'
    FROM (SELECT id, row_number() OVER (ORDER BY created_at) AS rn
            FROM public.patients WHERE doctor_id = d AND notes = 'DEMO_SEED') p
    RETURNING id, patient_id, start_date, start_time
  )
  INSERT INTO public.appointments
    (doctor_id, patient_id, series_id, appointment_date, appointment_time, status, notes)
  SELECT d, patient_id, id, start_date, start_time, 'scheduled', 'DEMO_SEED'
  FROM new_series;

  -- ── 10 payments, mixed status ─────────────────────────────────────────────
  INSERT INTO public.payments
    (doctor_id, patient_id, amount, payment_type, payment_method, status, payment_date, notes)
  SELECT d, p.id,
         (ARRAY[500, 800, 1200, 1500, 2000])[1 + (p.rn % 5)]::numeric,
         (ARRAY['consultation','physiotherapy_session','package','other'])[1 + (p.rn % 4)],
         (ARRAY['cash','upi','other'])[1 + (p.rn % 3)],
         (ARRAY['paid','paid','paid','pending','partially_paid'])[1 + (p.rn % 5)],
         CURRENT_DATE - (p.rn * 2)::integer,
         'DEMO_SEED'
  FROM (SELECT id, row_number() OVER (ORDER BY created_at) - 1 AS rn
          FROM public.patients WHERE doctor_id = d AND notes = 'DEMO_SEED') p;

  RAISE NOTICE 'Demo data seeded for %', d;
END $$;

-- What now exists.
SELECT
  (SELECT count(*) FROM public.patients          WHERE notes = 'DEMO_SEED') AS patients,
  (SELECT count(*) FROM public.attendances       WHERE notes = 'DEMO_SEED') AS attendances,
  (SELECT count(*) FROM public.appointments      WHERE notes = 'DEMO_SEED') AS appointments,
  (SELECT count(*) FROM public.appointment_series WHERE notes = 'DEMO_SEED') AS appointment_series,
  (SELECT count(*) FROM public.payments          WHERE notes = 'DEMO_SEED') AS payments;

-- ═══════════════════════════════════════════════════════════════════════════
--  TEARDOWN — uncomment and run to remove everything this script created.
--  Scoped by the tag, so it can only ever remove rows this script created.
-- ═══════════════════════════════════════════════════════════════════════════
-- DELETE FROM public.payments           WHERE notes = 'DEMO_SEED';
-- DELETE FROM public.appointments       WHERE notes = 'DEMO_SEED';
-- DELETE FROM public.appointment_series WHERE notes = 'DEMO_SEED';
-- DELETE FROM public.attendances        WHERE notes = 'DEMO_SEED';
-- DELETE FROM public.patients           WHERE notes = 'DEMO_SEED';
