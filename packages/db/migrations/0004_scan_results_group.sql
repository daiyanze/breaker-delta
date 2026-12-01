-- M3-02 (#57): the sources queries read each group's scans. Migrations only
-- add. Without it they read every group's scans of every run, once per group.
CREATE INDEX IF NOT EXISTS scan_results_group ON scan_results (group_id, slot);
