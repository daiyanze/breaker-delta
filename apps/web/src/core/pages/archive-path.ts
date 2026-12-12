/** The archive before 1.0's paths (ADR 0029, item 9), apart from its page so the topic pages can link to it. */
export const ARCHIVE_PATH = "/archive";
export const archiveDayPath = (day: string) => `${ARCHIVE_PATH}/${day}`;
