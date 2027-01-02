-- Keep `amount_paid` correct no matter which app version wrote the row.
--
-- 020 added `payments.amount_paid` and made every money figure derive from it:
--
--   earnings    = SUM(amount_paid)
--   outstanding = SUM(amount - amount_paid)
--
-- Clients older than 2.5.2 do not know the column exists. Their
-- `createPayment` spreads an input type without it and `updatePaymentStatus`
-- writes only `status`, so a payment they mark 'paid' lands on the column
-- default of 0 -- and then reads as fully outstanding, for ever, until the
-- doctor edits it by hand.
--
-- That cannot be solved by prompting people to update, for three reasons:
--
--   1. 020 has to reach production *before* the build that needs it, so there
--      is necessarily a window where the new schema serves the old app.
--   2. The update gate runs once per launch and does nothing when the settings
--      fetch fails, so a resident or offline install is never prompted.
--   3. Writes made offline are queued in AsyncStorage as a raw payload and
--      replayed verbatim later -- possibly after the user has updated. The
--      payload was captured by the old code and survives the update, so even a
--      forced update cannot correct it.
--
-- A BEFORE trigger closes all three at once: correctness stops depending on
-- which version wrote the row.

CREATE OR REPLACE FUNCTION public.payments_fill_amount_paid()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- No 2.5.2+ write can reach this branch: collectedAmount() in
  -- src/app/payment/add.tsx always sends amount_paid = amount for a paid row,
  -- and the form rejects a partial payment that is not strictly less than the
  -- total. So this only ever repairs a write from a client that predates the
  -- column.
  IF NEW.status = 'paid' AND NEW.amount_paid = 0 AND NEW.amount > 0 THEN
    NEW.amount_paid := NEW.amount;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payments_fill_amount_paid ON public.payments;
CREATE TRIGGER payments_fill_amount_paid
  BEFORE INSERT OR UPDATE ON public.payments
  FOR EACH ROW
  EXECUTE FUNCTION public.payments_fill_amount_paid();

-- Deliberately not handled: a 'partially_paid' row from an old client. How
-- much was collected was never sent, so there is nothing to recover and any
-- guess would invent revenue. It keeps amount_paid = 0, which is what it
-- contributed before 020 as well, and the doctor can correct it by editing the
-- payment. Production held no partially_paid rows when 020 was applied.
--
-- The trigger is cheap enough to keep permanently, and doing so leaves the
-- same protection in place for the next schema change. Drop it only with a
-- deliberate decision:
--
--   DROP TRIGGER IF EXISTS payments_fill_amount_paid ON public.payments;
--   DROP FUNCTION IF EXISTS public.payments_fill_amount_paid();
