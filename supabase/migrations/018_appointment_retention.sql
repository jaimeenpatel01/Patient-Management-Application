-- Appointment retention: the app keeps and shows two months of appointment
-- history (HISTORY_MONTHS in src/lib/appointmentWindow.ts). Anything older is
-- hidden by the Past segment, and these functions clear it out of the database
-- from the admin portal's Maintenance tab.
--
-- Scope: appointments only. The attendances table — the record that a visit
-- actually happened, and what payments hang off — is never touched, so
-- purging history does not change revenue, patient or attendance reporting.
--
-- Service-role only, like every other admin_* function.

-- Keep the retention window in step with the app. Both functions reject a
-- value outside this range so a stray 0 can't delete every appointment.
CREATE OR REPLACE FUNCTION public.admin_retention_cutoff(p_months INTEGER)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p_months IS NULL OR p_months < 1 OR p_months > 60 THEN
    RAISE EXCEPTION 'Retention must be between 1 and 60 months, got %', p_months;
  END IF;
  RETURN (current_date - (p_months || ' months')::INTERVAL)::DATE;
END;
$$;

-- What a purge would remove, so the portal can show it before anything is deleted.
CREATE OR REPLACE FUNCTION public.admin_old_appointment_stats(p_months INTEGER DEFAULT 2)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cutoff DATE := public.admin_retention_cutoff(p_months);
BEGIN
  RETURN json_build_object(
    'months', p_months,
    'cutoff', v_cutoff,
    'appointments', (SELECT count(*) FROM public.appointments WHERE appointment_date < v_cutoff),
    -- Never marked completed/cancelled/no_show, so no attendance was ever
    -- logged for them. These exist nowhere else and are lost for good.
    'unmarked', (SELECT count(*) FROM public.appointments
                  WHERE appointment_date < v_cutoff AND status = 'scheduled'),
    'completed', (SELECT count(*) FROM public.appointments
                   WHERE appointment_date < v_cutoff AND status = 'completed'),
    'doctors', (SELECT count(DISTINCT doctor_id) FROM public.appointments WHERE appointment_date < v_cutoff),
    'oldest', (SELECT min(appointment_date) FROM public.appointments),
    -- Series left with no occurrences once the old ones go.
    'series', (SELECT count(*) FROM public.appointment_series s
                WHERE s.start_date < v_cutoff
                  AND NOT EXISTS (SELECT 1 FROM public.appointments a
                                   WHERE a.series_id = s.id AND a.appointment_date >= v_cutoff)),
    'attendances_kept', (SELECT count(*) FROM public.attendances WHERE attendance_date < v_cutoff)
  );
END;
$$;

-- Permanently delete appointments older than the retention window, plus any
-- series left with no occurrences at all. Irreversible.
CREATE OR REPLACE FUNCTION public.admin_purge_old_appointments(p_months INTEGER DEFAULT 2)
RETURNS JSON
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cutoff DATE := public.admin_retention_cutoff(p_months);
  v_appointments INTEGER;
  v_series INTEGER;
BEGIN
  DELETE FROM public.appointments WHERE appointment_date < v_cutoff;
  GET DIAGNOSTICS v_appointments = ROW_COUNT;

  -- Only series whose last occurrence has now gone. A series still running
  -- keeps its future occurrences, so it is never caught by this.
  DELETE FROM public.appointment_series s
   WHERE s.start_date < v_cutoff
     AND NOT EXISTS (SELECT 1 FROM public.appointments a WHERE a.series_id = s.id);
  GET DIAGNOSTICS v_series = ROW_COUNT;

  RETURN json_build_object(
    'months', p_months,
    'cutoff', v_cutoff,
    'appointments_deleted', v_appointments,
    'series_deleted', v_series
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_retention_cutoff(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_old_appointment_stats(INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_purge_old_appointments(INTEGER) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.admin_retention_cutoff(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_old_appointment_stats(INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_purge_old_appointments(INTEGER) TO service_role;
