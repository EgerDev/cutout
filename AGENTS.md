# Working on Cutout

Cutout processes images in the browser. Keep original files, masks and edits on the user's device. The application is MIT. Models, decoder sources, third-party notices and historical grants have their own terms in [the provenance inventory](docs/provenance.md).

Use Node 24 for the release check. Install from the lockfile with `npm ci --ignore-scripts`, then run `node scripts/patch-dependencies.mjs`. A runtime update must pass the patch check, real inference and browser cache-integrity tests. Use the current [release ledger](docs/release/IMPLEMENTATION_PLAN.md) for scope and the [deployment guide](DEPLOYMENT.md) for local commands.

Keep raw traces, local profiles, private history and externally licensed benchmark images outside release archives. Record identities, measurements, environment limits and instructions to repeat a check. Keep hosted CI, software rendering, device emulation and native hardware results distinct.
