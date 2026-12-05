// The emails (#273): local mode's counterpart of the Worker's `MailEntrypoint`.
export { type ConfirmInput, confirmEmail } from "../core/mail.ts";
export { localShareCards } from "./cards.ts";
export { type LocalPipeline, type LocalPipelineOptions, startPipeline } from "./server.ts";
