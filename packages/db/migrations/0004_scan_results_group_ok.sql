-- M3-02 (#57): the sources queries read each group's good and missed scans.
-- Migrations only add. `ok` comes before `slot` so that the last missed scan
-- of a group that never missed is not a walk over all its scans.
CREATE INDEX IF NOT EXISTS scan_results_group_ok ON scan_results (group_id, ok, slot);
