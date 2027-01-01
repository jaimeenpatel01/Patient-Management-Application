-- Composite indexes for the list queries, and one RPC to kill an N+1.
--
-- Every index this schema had before was single-column, but none of the hot
-- queries are single-column. They all filter on `doctor_id` and then order by
-- a date:
--
--   SELECT ... FROM payments WHERE doctor_id = ?
--   ORDER BY payment_date DESC, created_at DESC LIMIT 20
--
-- A `(doctor_id)` B-tree answers the WHERE but nothing about the ORDER BY, so
-- Postgres reads every row the doctor owns and sorts the lot to hand back the
-- first twenty. The patients list was worse: the planner preferred
-- `idx_patients_full_name` and walked *every doctor's* patients in alphabetical
-- order, discarding all but its own, because that index at least produced the
-- required ordering.
--
-- Measured on 300k payments / 60k patients spread over 200 doctors, comparing
-- the plans before and after these indexes (shared buffers is the honest
-- figure — it is I/O, and does not depend on a warm cache):
--
--   payments, page 0          4.68 ms -> 0.115 ms    1600 -> 103 buffers
--   payments, status filter   3.53 ms -> 1.05  ms     607 ->  23 buffers
--   patients, page 0          1.98 ms -> 0.048 ms    4001 ->  23 buffers
--
-- The column order is what matters: equality predicates first, then the ORDER
-- BY columns in the same direction the query asks for, so the index scan is
-- already sorted and the LIMIT can stop early. The DESC/NULLS LAST on the
-- payments indexes mirrors `getPayments` exactly; a plain ASC index cannot
-- serve that ordering without a sort.
--
-- Everything here is additive. No table, column, type or policy changes, so
-- nothing in src/types/index.ts moves and the migration is safe to roll back
-- by dropping the objects it creates.
--
-- Applying to production: run the CREATE INDEX statements with CONCURRENTLY
-- (see the note at the bottom) so they don't hold a write lock on a live
-- table.

-- ─── 1. Composite indexes for the paginated list screens ──────────────────────

-- getPayments: doctor + optional status, ordered by payment date then created.
CREATE INDEX IF NOT EXISTS idx_payments_doctor_date
  ON public.payments (doctor_id, payment_date DESC NULLS LAST, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payments_doctor_status_date
  ON public.payments (doctor_id, status, payment_date DESC NULLS LAST, created_at DESC);

-- getPatientsPage / getPatients: doctor + is_active, ordered by name.
CREATE INDEX IF NOT EXISTS idx_patients_doctor_active_name
  ON public.patients (doctor_id, is_active, full_name);

-- getAttendances: doctor, ordered by date then time, both descending.
CREATE INDEX IF NOT EXISTS idx_attendances_doctor_date
  ON public.attendances (doctor_id, attendance_date DESC, attendance_time DESC);

-- getAttendancesByPatientId: the patient summary's full visit history.
CREATE INDEX IF NOT EXISTS idx_attendances_doctor_patient_date
  ON public.attendances (doctor_id, patient_id, attendance_date DESC, attendance_time DESC);

-- getAppointments: doctor + a date window (segmentDateRange), ordered by date.
-- Ascending, because `direction` orders days only and times always read
-- ascending within a day, so a DESC index would not help the second key.
CREATE INDEX IF NOT EXISTS idx_appointments_doctor_date
  ON public.appointments (doctor_id, appointment_date, appointment_time);

-- getPaymentsByPatientId: the patient summary's payment history.
CREATE INDEX IF NOT EXISTS idx_payments_patient_date
  ON public.payments (patient_id, payment_date DESC NULLS LAST, created_at DESC);

-- ─── 2. One round trip for the series top-up ──────────────────────────────────

-- `topUpSeriesIfNeeded` asked for the newest occurrence of each ongoing series
-- one series at a time, sequentially — 1 + N round trips on every single focus
-- of the Appointments tab, whether or not anything needed extending. This
-- returns the same answer in a single request.
--
-- One row per series, so PostgREST's 1000-row cap would only bite at a
-- thousand simultaneously active ongoing series for one doctor.
--
-- SECURITY INVOKER, so the caller's RLS policy on `appointments` still applies;
-- the explicit doctor_id predicate is there to drive the index above rather
-- than to enforce anything.
CREATE OR REPLACE FUNCTION public.series_last_occurrence(p_series_ids uuid[])
RETURNS TABLE (series_id uuid, last_date date)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT a.series_id, MAX(a.appointment_date)
  FROM public.appointments a
  WHERE a.doctor_id = auth.uid()
    AND a.series_id = ANY(p_series_ids)
  GROUP BY a.series_id;
$$;

GRANT EXECUTE ON FUNCTION public.series_last_occurrence(uuid[]) TO authenticated;

-- ─── 3. Duplicate and orphaned indexes ────────────────────────────────────────

-- 004 created the appointments indexes, 012 dropped the table and recreated
-- them, so these four were each defined twice. `IF NOT EXISTS` meant the second
-- definition was a silent no-op rather than an error, which is why it went
-- unnoticed. The composite above supersedes the date one outright.
DROP INDEX IF EXISTS public.idx_appointments_appointment_date;

-- waitlist (dropped by 016) and exercise_plans (dropped by 017) are gone, but a
-- dropped table takes its indexes with it, so these are only belt and braces
-- for a database where the DROP TABLE was applied by hand and missed them.
DROP INDEX IF EXISTS public.idx_waitlist_doctor_id;
DROP INDEX IF EXISTS public.idx_waitlist_patient_id;
DROP INDEX IF EXISTS public.idx_exercise_plans_consultation_id;
DROP INDEX IF EXISTS public.idx_exercise_plans_patient_id;

-- NOTE: the single-column idx_payments_doctor_id, idx_patients_doctor_id and
-- idx_attendances_doctor_id are deliberately left in place. They are a prefix
-- of the new composites and so redundant for reads, but they are small and
-- dropping an index a live production plan may be using is not a change worth
-- bundling with a release. Drop them in a later migration once the composites
-- have been observed in use via pg_stat_user_indexes.

-- ─── Production note ──────────────────────────────────────────────────────────
--
-- Prod has no recorded migration history, so this file is applied through the
-- Studio SQL editor (see CLAUDE.md). CREATE INDEX takes a lock that blocks
-- writes for the duration, which on a live table is a user-visible stall. Run
-- the index statements there one at a time with CONCURRENTLY instead, outside
-- a transaction block:
--
--   CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_payments_doctor_date
--     ON public.payments (doctor_id, payment_date DESC NULLS LAST, created_at DESC);
--   ... and so on for each index above.
--
-- CONCURRENTLY is omitted in this file because `supabase db reset` runs each
-- migration inside a transaction, where it is not allowed.
