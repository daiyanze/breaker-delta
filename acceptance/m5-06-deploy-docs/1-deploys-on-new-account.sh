#!/bin/sh
# Criterion: "Following the guide deploys successfully on a new account."
# Follows the guide's commands against a brand-new account (a stand-in for the
# Cloudflare API, no network), then runs the Workers as uploaded. See follow-guide.mjs.
exec bun acceptance/m5-06-deploy-docs/follow-guide.mjs
