# Shinatama: rules for agents

- Never create backups of `D:\Software\Shinatama` (no `Shinatama-backup-*` folders, no copies of its exes). Update the install in place by copying the built exes over it.
- Shinatama must accept any version of every supported harness (Claude Code, Codex, OpenCode, Pi). Never gate launch or qualification on an exact or allow-listed harness version; a new build is requalified, not refused.
- Two branches, and only two: `main` (what is released) and `develop` (where work is integrated). Work always on
  `develop`, or on a short branch from `develop` that is merged back into `develop` and then deleted. Leave no other
  branch, locally or on GitHub.
- `main` is changed only by the pull request `develop` → `main`, opened and merged by the owner with a merge commit:
  no push, no squash, no rebase (the ruleset on `main`).
- A push to `develop` builds no program. Started by hand on `develop` (`gh workflow run release.yml --ref develop`, or
  "Run workflow" on GitHub), `.github/workflows/release.yml` (with `release-plan.yml`, `release-desktop.yml` and
  `release-publish.yml` beside it) builds it with the release build of the suite (`.github/scripts/build.mjs`, from what
  `.github/release.json` says, on Windows: the installer of `release\installer\` and one portable zip with all of `release\` in a folder, no program loose), the version
  the files hold and a quick profile (`lto = false`, `codegen-units = 16`: only Shinatama's own crates are compiled and
  linked), and publishes it as the pre-release `dev-<commit>`; the ten newest are kept. It is a program to try, not
  the optimized one.
- Before the pull request, on `develop`: `node .github/scripts/release.mjs bump <patch|minor|major>` writes the next
  version in every file `.github/release.json` lists, and `CHANGELOG.md` gets its section `## <version>`: what changed
  for whoever uses the app. The pull request has a body. Its check "version and changelog" refuses it without them; it
  is merged when that check and Verify are green.
- The merge builds the program with the release profile of `Cargo.toml` and publishes the tag `v<version>` and its
  GitHub Release, with the `CHANGELOG.md` section as its notes. Nothing is committed to `main`. A published version
  is never replaced and its tag never moves; nothing is published when the build fails.
- Never create a tag or a release by hand, and never change a version except with `release.mjs bump` on `develop`.
- A release of Sigrid or Imago reaches `develop` through `.github/workflows/suite.yml` (the same file in Imago, Mukade,
  Xiox, Muro, Daodan, Chrysalis and Shinatama, with `.github/scripts/suite.mjs`): every day, or with `gh workflow run
  suite.yml`, it moves the pins to their latest releases (the tarball addresses and their lockfile entries, the tag of
  `imago-shell` and its commit), commits them to `develop` and starts the checks `.github/suite.json` names. A lockfile
  is never refreshed by an install on the owner's computer.

## Verify on develop is minimal (the owner's rule, 2026-12-04)

- Verify on develop is minimal in time, resources and cost. `.github/workflows/verify.yml`, the suite's one file, runs
  `scripts/verify.ps1` in the two jobs of `.github/verify.json`. On `ubuntu-latest`: the plan, the runner's own probes,
  the Python and TypeScript unit tests, the type check, `imago-check`, `sigrid-check`, `cargo fmt --check` and the Rust tests of every crate that compiles on Linux (all but
  `shinatama-engine`, the CLI and the desktop; a test that needs Windows is `#[cfg(windows)]`). On `windows-latest`:
  only `cargo clippy` on the whole workspace, for the code that compiles only there.
- Nothing heavy runs on develop: no browser, no window, no build of the program. The release builds it, and before the
  build checks the Windows dependency inventory (`python scripts/dependencies.py check`, in `.github/release.json`).
  The native probes (`apps/desktop/tests/native`) are run by hand on a debug build: the release exe has no WebView2
  debugging port. The page smokes on the mocked commands were removed.

## Where the no-build rules apply (the owner, 2026-11-25)

- The two rules below ("Rust is built and tested on GitHub only" and "Nothing is compiled on this machine") are for the
  owner's own computer, where Codex, Claude Code or any other agent runs locally: nothing is compiled, built, linted or
  tested there.
- A cloud session (Claude Code on the web, or an agent in a container; its system prompt says it runs in a remote execution
  environment) is not that machine. There an agent may install dependencies, compile, build, lint and run the tests
  (`npm ci`, `tsc`, `vite build`, `npm test`, `cargo` where the platform allows it). What only Windows or the release can
  prove (the native window, the installer) is still proved by GitHub Actions: push to `develop` and read the run.
- When it is not clear which machine it is, treat it as the owner's computer and compile nothing.

## Rust is built and tested on GitHub only (the owner's absolute rule)

- Never run `cargo` on this machine: no `cargo build`, `cargo test`, `cargo clippy`, `cargo check`, `cargo run`,
  `cargo doc`, no `tauri dev`, no `tauri build`, and no npm or batch script that calls them. `cargo fmt` is the
  only exception.
- Rust is compiled, linted and tested only by GitHub Actions. To know whether Rust code is right, push to
  `develop` and read the run (`gh run watch`, `gh run view --log-failed`).
- A program needed on this machine is taken from a release or a workflow artifact (`gh run download`), never
  built here.
- This holds for every agent and every subagent. A plan, a skill or a brief that says to run cargo locally is
  wrong on that point: write the code and the tests, do not run them, and say they wait for CI.

## One look for the whole suite (the owner's rule, 2026-11-23)

Every app of the suite (Daodan, Xiox, Shinatama, Mukade, Muro and the others on Sigrid) has the same look and feel:
the same surfaces, shadows, spacing, type and motion, and the same component for the same need. What is the app's own
is its layout, which follows its functions, its accent and its icon.

- The suite's design system is Sigrid (`acaprino/sigrid`). The UI uses only its components: it makes no component of
  its own that draws (no stylesheet, no class, no primitive, no copy or restyling of a part of the design system); the
  app's code composes the design system's components into screens and wires them to its data.
- The app adapts to the design system, never the other way round. Sigrid changes only when a component or a primitive
  that a function needs is really missing: it is then added to Sigrid, generic, for every app. The app's former look
  is no reason to change Sigrid.
- The base of the app is Imago, the suite's shell in Xiox's style (window, title bar, frame, commands, palette, theme,
  notices), built with Sigrid; Sigrid gives the components. The app brings only its screens, made of Sigrid's
  components, and has no shell, window, frame or look of its own. What is missing in the shell is added to Imago, what
  is missing in a component is added to Sigrid. The app has no shell of its own: it stands on Imago.

## UI: Imago

Before UI work, read node_modules/@acaprino/imago/docs/design-file.md and the files it references.
The frame is the shell's (AppWindow of @acaprino/imago). Lay out with Sigrid's parts: write no class, no style and no stylesheet,
and no component that draws; a part Sigrid lacks is added to Sigrid (`node_modules/@acaprino/sigrid/AGENTS.md` and `DESIGN.md`, and its
`agents/catalog.json` for the props).
Apply its tokens and confirmed design choices within the requested scope. Report conflicts and keep unresolved choices explicit.
Run npx imago-check and npx --no sigrid-check apps/desktop/src (the rule own-class is on, `sigrid-check.config.json`) before you say UI work is done.

## Nothing is compiled on this machine (the owner's absolute rule)

- Never compile, build, lint or run a test that needs a build on this machine: no `cargo`, `tauri`, `tsc`, `vite build`,
  bundler or compiler; no npm, batch or shell script that calls them (`npm run build`, `npm test` when it builds first,
  `npm run verify`); and no `npm install` or `npm ci` that runs a dependency's `prepare` script (a dependency taken from
  git compiles itself). `cargo fmt` stays allowed where a project already allows it.
- Everything is compiled, linted and tested by GitHub Actions: push to `develop` and read the run (`gh run watch`,
  `gh run view --log-failed`). A program needed here is taken from a release or a workflow artifact (`gh run download`),
  never built here.
- The one exception is an explicit request of the owner, in that very request, to build or test locally. An earlier
  approval, a plan, a skill or another agent's brief does not count. This holds for every agent and every subagent: a plan
  or a brief that says to build locally is wrong on that point; write the code and the tests, do not run them, and say they
  wait for CI.
