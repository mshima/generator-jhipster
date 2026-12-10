# EJS cache check

Compares the output of JHipster generations rendered by EJS (no cache) with the `formatEditor` feature of
yeoman-generator and the EJS format of `@yeoman/ejs-editor`, with its compiled template cache, and with compiled
templates (`compiledTemplates: true`).

Not published dependencies, copied by hand into `node_modules`:

- `yeoman-generator`: the `format-editor-feature` branch (d33adfe), built with `tsc`.
- `@yeoman/format-editor` and `@yeoman/ejs-editor`: `dist` and `package.json` of yeoman-api main (1dbc602) plus a test commit (63279f9).

Environment variables read by `generators/base-core/generator.ts`:

- `JHI_EJS_FORMAT_EDITOR=1`: the format editor with the EJS format and its cache; `compiled`: with compiled templates.
- `JHI_EJS_CACHE_OFF=1`: no `cache: true` passed to EJS in tests.
- `JHI_RECORD=1`: the templates rendered, in the result of `run2.spec.ts`.
- `JHI_RECORD_OUT=<file>`: each rendered file and the sha256 of its contents, in render order.

Files:

- `run.spec.ts`: 4 applications, timings over `ROUNDS` rounds, hashes written to `OUT`.
- `run2.spec.ts`: every application of the CI JDL samples, extra configs, generate-blueprint and workspaces.
- `compile-all.mjs`: compiles every template to `<template>.cjs` (not committed, run it before the `compiled` mode).
