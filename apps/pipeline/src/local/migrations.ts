/// <reference path="./sql.d.ts" />
/**
 * The migrations, embedded in the build: the content database's, and the
 * private database's (#81, `PRIVATE_MIGRATIONS`, bd-private). `bun build --compile` bundles text
 * imports, so the local executable needs no `packages/db/migrations` folder.
 * Add a line here with every new migration; a test fails if one is missing.
 */
import m0000 from "../../../../packages/db/migrations/0000_init.sql" with { type: "text" };
import m0001 from "../../../../packages/db/migrations/0001_run_steps.sql" with { type: "text" };
import m0002 from "../../../../packages/db/migrations/0002_content.sql" with { type: "text" };
import m0003 from "../../../../packages/db/migrations/0003_model_usage.sql" with { type: "text" };
import m0004 from "../../../../packages/db/migrations/0004_scan_results_group_ok.sql" with {
  type: "text",
};
import m0005 from "../../../../packages/db/migrations/0005_source_facts.sql" with { type: "text" };
import m0006 from "../../../../packages/db/migrations/0006_evidence.sql" with { type: "text" };
import m0007 from "../../../../packages/db/migrations/0007_desk_audit.sql" with { type: "text" };
import m0008 from "../../../../packages/db/migrations/0008_review_attempts.sql" with {
  type: "text",
};
import m0009 from "../../../../packages/db/migrations/0009_setup_steps.sql" with { type: "text" };
import m0010 from "../../../../packages/db/migrations/0010_rows_written.sql" with { type: "text" };
import m0011 from "../../../../packages/db/migrations/0011_run_rows_written.sql" with {
  type: "text",
};
import m0012 from "../../../../packages/db/migrations/0012_model_jobs.sql" with { type: "text" };
import m0013 from "../../../../packages/db/migrations/0013_model_jobs_created.sql" with {
  type: "text",
};
import m0014 from "../../../../packages/db/migrations/0014_without_rowid.sql" with { type: "text" };
import m0015 from "../../../../packages/db/migrations/0015_run_retries.sql" with { type: "text" };
import m0016 from "../../../../packages/db/migrations/0016_imported_topics.sql" with {
  type: "text",
};
import m0017 from "../../../../packages/db/migrations/0017_legacy_slugs.sql" with { type: "text" };
import m0018 from "../../../../packages/db/migrations/0018_assign_jobs.sql" with { type: "text" };
import m0019 from "../../../../packages/db/migrations/0019_news_images.sql" with { type: "text" };
import m0020 from "../../../../packages/db/migrations/0020_facts_not_found.sql" with {
  type: "text",
};
import m0021 from "../../../../packages/db/migrations/0021_topic_scope.sql" with { type: "text" };
import m0022 from "../../../../packages/db/migrations/0022_topic_attention.sql" with {
  type: "text",
};
import m0023 from "../../../../packages/db/migrations/0023_wave_momentum.sql" with { type: "text" };
import m0024 from "../../../../packages/db/migrations/0024_event_points.sql" with { type: "text" };
import m0025 from "../../../../packages/db/migrations/0025_model_call_failure.sql" with {
  type: "text",
};
import p0000 from "../../../../packages/private-db/migrations/0000_subscribers.sql" with {
  type: "text",
};
import p0001 from "../../../../packages/private-db/migrations/0001_subscriber_token_key.sql" with {
  type: "text",
};
import p0002 from "../../../../packages/private-db/migrations/0002_alert_mails.sql" with {
  type: "text",
};
import p0003 from "../../../../packages/private-db/migrations/0003_send_content.sql" with {
  type: "text",
};
import p0004 from "../../../../packages/private-db/migrations/0004_subscriber_script.sql" with {
  type: "text",
};

export interface Migration {
  name: string;
  sql: string;
}

export const MIGRATIONS: readonly Migration[] = [
  { name: "0000_init.sql", sql: m0000 },
  { name: "0001_run_steps.sql", sql: m0001 },
  { name: "0002_content.sql", sql: m0002 },
  { name: "0003_model_usage.sql", sql: m0003 },
  { name: "0004_scan_results_group_ok.sql", sql: m0004 },
  { name: "0005_source_facts.sql", sql: m0005 },
  { name: "0006_evidence.sql", sql: m0006 },
  { name: "0007_desk_audit.sql", sql: m0007 },
  { name: "0008_review_attempts.sql", sql: m0008 },
  { name: "0009_setup_steps.sql", sql: m0009 },
  { name: "0010_rows_written.sql", sql: m0010 },
  { name: "0011_run_rows_written.sql", sql: m0011 },
  { name: "0012_model_jobs.sql", sql: m0012 },
  { name: "0013_model_jobs_created.sql", sql: m0013 },
  { name: "0014_without_rowid.sql", sql: m0014 },
  { name: "0015_run_retries.sql", sql: m0015 },
  { name: "0016_imported_topics.sql", sql: m0016 },
  { name: "0017_legacy_slugs.sql", sql: m0017 },
  { name: "0018_assign_jobs.sql", sql: m0018 },
  { name: "0019_news_images.sql", sql: m0019 },
  { name: "0020_facts_not_found.sql", sql: m0020 },
  { name: "0021_topic_scope.sql", sql: m0021 },
  { name: "0022_topic_attention.sql", sql: m0022 },
  { name: "0023_wave_momentum.sql", sql: m0023 },
  { name: "0024_event_points.sql", sql: m0024 },
  { name: "0025_model_call_failure.sql", sql: m0025 },
];

/** The private database's migrations (`packages/private-db/migrations`), applied to its own file. */
export const PRIVATE_MIGRATIONS: readonly Migration[] = [
  { name: "0000_subscribers.sql", sql: p0000 },
  { name: "0001_subscriber_token_key.sql", sql: p0001 },
  { name: "0002_alert_mails.sql", sql: p0002 },
  { name: "0003_send_content.sql", sql: p0003 },
  { name: "0004_subscriber_script.sql", sql: p0004 },
];
