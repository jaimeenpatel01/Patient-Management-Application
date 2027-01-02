-- 023_patient_delete_cascade.sql
--
-- Deleting a patient now removes the patient for good, and every row hanging
-- off it goes with it: attendances, appointment_series and appointments,
-- consultations, diagnoses, treatments, payments and document metadata.
--
-- All of that is already carried by `ON DELETE CASCADE` in 001/004/012, so on
-- a database built from this folder this migration changes nothing. It exists
-- because production has no recorded migration history — its SQL was applied
-- by hand — so a foreign key there could have been created without the
-- cascade. A missing cascade would not fail quietly: the delete would abort
-- with a foreign-key violation and the doctor could never remove the patient.
--
-- The block repairs any single-column foreign key pointing at patients(id)
-- whose delete action is not CASCADE, and is safe to run repeatedly.

DO $$
DECLARE
  fk RECORD;
BEGIN
  FOR fk IN
    SELECT
      c.conname,
      c.conrelid::regclass AS child_table,
      a.attname            AS child_column
    FROM pg_constraint c
    JOIN pg_attribute a
      ON a.attrelid = c.conrelid
     AND a.attnum = c.conkey[1]
    WHERE c.contype = 'f'
      AND c.confrelid = 'public.patients'::regclass
      AND array_length(c.conkey, 1) = 1
      AND c.confdeltype <> 'c'   -- 'c' = ON DELETE CASCADE
  LOOP
    RAISE NOTICE 'Repairing % on % (no ON DELETE CASCADE)', fk.conname, fk.child_table;

    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.child_table, fk.conname);
    EXECUTE format(
      'ALTER TABLE %s ADD CONSTRAINT %I FOREIGN KEY (%I) '
      'REFERENCES public.patients(id) ON DELETE CASCADE',
      fk.child_table, fk.conname, fk.child_column
    );
  END LOOP;
END $$;
