-- Matches the existing Bed entity. This must be an additive migration because
-- the initial facility migration may already be applied in Supabase.
ALTER TABLE bed
    ADD COLUMN disability_accessible BOOLEAN;
