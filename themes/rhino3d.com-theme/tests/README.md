# Site tests (before / after)

These tests find unwanted changes in a site that uses `rhino3d.com-theme`: rhino3d.com, developer.rhino3d.com and bongo. See WWW-3930.

The tool builds the site two times:

- **Before**: a commit (default: the point where your branch started from `master`/`main`).
- **After**: your working copy, with all changes that you did not commit.

Then it compares the two builds and makes a report.

## When to use

Run the tests before you commit one of these changes:

- A theme sync (`script/theme-sync.py`)
- A new Hugo version (`version:` in `.forestry/settings.yml`)
- Changes to JavaScript, layouts, partials, shortcodes or SCSS
- Changes to the Launch tool

## Install (one time)

Run all commands in this file from the root folder of the site, for example `~/dev/mcneel/rhino3d.com`.

macOS:

```sh
bash themes/rhino3d.com-theme/tests/bootstrap.sh
```

Windows (PowerShell):

```powershell
powershell -ExecutionPolicy Bypass -File themes\rhino3d.com-theme\tests\bootstrap.ps1
```

The script installs Node.js (with Homebrew or winget, if Node.js is missing), the test packages and the browsers (Chromium, Firefox and WebKit). You can run it again at any time.

## Run

```sh
bash themes/rhino3d.com-theme/tests/run.sh compare --open
```

On Windows: `powershell -ExecutionPolicy Bypass -File themes\rhino3d.com-theme\tests\run.ps1 compare --open`

A full run with one browser takes approximately 8 minutes for rhino3d.com.

Useful options:

| Option | Use |
|---|---|
| `--base <ref>` | Compare with a different commit, branch or tag. Example: `--base HEAD` compares only the changes that you did not commit. |
| `--browsers chromium,firefox,webkit` | The browsers to use. Default: `chromium`. |
| `--languages de,cs,jp` | Also build and screenshot these languages. |
| `--only /features/` | Only screenshot pages whose path contains this text. |
| `--no-visual` | Do only the build checks (fast, no browsers). |
| `--viewports 375,1280` | The widths for the screenshots, in pixels. |
| `--threshold <pixels>` | The number of changed pixels that a screenshot can have and still count as the same. Default: 300. |
| `--metrics` | Add the slowest Hugo templates to the report. |

Use `run.sh --help` to see all options.

## Check the "Open in Rhino" links

```sh
bash themes/rhino3d.com-theme/tests/run.sh open-rhino
```

On Windows: `powershell -ExecutionPolicy Bypass -File themes\rhino3d.com-theme\tests\run.ps1 open-rhino`

This builds your working copy in all languages and makes sure that each `open-rhino` link points to a file in the build. Use `--languages es,de` to build fewer languages. The command exits with 0 if all links are correct and 1 if one or more links point to a missing file. See WWW-3922.

## Check the space after command links

```sh
bash themes/rhino3d.com-theme/tests/run.sh command-spacing
```

On Windows: `powershell -ExecutionPolicy Bypass -File themes\rhino3d.com-theme\tests\run.ps1 command-spacing`

This builds your working copy in all languages and makes sure that no `rhino-command` link has a space before the punctuation that follows it (for example, "**ScaleEach** ." instead of "**ScaleEach**."). Use `--languages es,de` to build fewer languages. The command exits with 0 if there is no space and 1 if there is. See WWW-3941.

## Check the heading IDs

```sh
bash themes/rhino3d.com-theme/tests/run.sh heading-ids
```

On Windows: `powershell -ExecutionPolicy Bypass -File themes\rhino3d.com-theme\tests\run.ps1 heading-ids`

This builds your working copy in all languages and examines each heading that `render-heading.html` makes. Each heading must have an ID, and its anchor link must go to that ID. On English pages, the ID must come from the visible heading text only (for example, `#bongo`, not `#bongodownloadbongo20release`). Use `--languages en` for a fast run. The command exits with 0 if all IDs are correct and 1 if one or more IDs are bad. See WWW-3950.

The command also shows these items, which do not cause a failure:

- **WARNING**: two headings on one page have the same ID, or a heading line has only a shortcode in it.
- **info**: the number of headings on translated pages whose ID is not on the English page. A translated page uses the English IDs, so this number is usually small. Pages where the translator added or removed headings increase it.

## Read the report

The report is in `<site>/.site-tests/report/summary.html`. Git ignores this folder.

Each line has a level:

- **ERROR**: something is broken. Examples: the build failed, a page became almost empty, there is a new Hugo error, or the build is 10 times slower.
- **REVIEW**: something changed. Make sure that the change is correct. Examples: screenshots are different, pages were removed, there are new broken links or new Hugo warnings, or the build is 3 times slower.
- **info**: for reference only.

For screenshot differences, click **Open the visual report**. Each test shows the before image ("Expected"), the after image ("Actual") and the difference ("Diff").

If a change is correct, commit it. The next comparison then uses it as "before". There is no other approval step.

The command exits with 0 if there are no ERROR or REVIEW lines, 1 if there are, and 2 if the tool itself failed.

## What the tests check

Build checks (all pages):

- The build finishes, with no new Hugo errors or warnings.
- Build time. A build that is 3 times slower shows as REVIEW, and 10 times slower shows as ERROR.
- Pages that were added or removed.
- Pages that lost more than half of their text (a blank page with no build error, as in WWW-2680).
- Changed redirects (aliases), as in WWW-2866.
- New broken internal links and images.
- Pages whose internal links now go to a different page. Example: a theme change that makes a "New in V9" badge link to a page that the site does not have.
- Changes to the hosts in the sitemap (WWW-1794).

Screenshot checks: the pages in `<site>/tests/pages.yml`, at each width in that file, in each browser. A screenshot counts as changed when more than 300 pixels changed (`--threshold` changes this number). Only pixels in groups count. Single pixels at the edges of letters are not counted, because text drawing can change by part of a pixel from one load to the next. If "before" and "after" are different, the tool loads both pages again, up to 3 times. A real change is different each time. If the pages match on a new load, the report shows the page as "unstable" (info).

Behaviour checks: the same pages, at the smallest and the largest width. The tool records these items on each side and reports only the items that changed:

- JavaScript errors, and local files that did not load
- Broken images
- A page that is wider than the window (horizontal scroll on phones)
- The viewport meta tag and the number of `<h1>` headings
- The menu button on small screens opens the menu
- The navigation dropdowns open on hover
- A link in the table of contents scrolls to its heading; the modern TOC on small screens
- Tabs change the panel
- Code blocks are 550 px tall or less, and the expand button opens the full-screen view and Escape closes it
- Callouts open and close
- The image lightbox on modern pages opens and closes with Escape

## How it works

- The "before" commit is checked out in a git worktree in `~/.cache/rhino3d-site-tests/<site>/` (on Windows: `%LOCALAPPDATA%\rhino3d-site-tests\`). The builds and the Hugo binaries are also kept there.
- Each side uses the Hugo version from its own `.forestry/settings.yml`. The tool downloads that version if necessary.
- The builds use the production settings with `MCNEEL_REGION=NAPA`, as `script/deploy.sh` does. The build does not run `regionize.sh` or `localization-police.py`, because these scripts change files in the repo.
- A small local web server serves each build in the same way as the S3 bucket. For the screenshots, it sends only the first frame of each GIF, and SVG files without their animations.
- Each test loads the "before" page and the "after" page in new browser windows, one after the other, and compares them.
- To make the screenshots stable, the tool:
  - blocks analytics, chat, login, video, the 3D model viewer and other third-party embeds
  - paints over iframes, videos and canvases (gray boxes)
  - starts the page clock at the same time on each side, and lets scripts run for a fixed time only (so carousels and timers stop at the same point)
  - stops CSS animations
  - scrolls through the page, so lazy images load and scroll effects run
  - makes `Math.random` return the same values each time.

## Effect on the sites and on deploys

None. Hugo reads only its own folders (`archetypes`, `assets`, `content`, `data`, `i18n`, `layouts`, `static`), so it does not read `tests/` or `.site-tests/`, and build times do not change (checked: 6.0–6.3 s with and without the tests). The deploy scripts upload only `public/`, and the tests never write to `public/`. As a second guard, `script/deploy.sh` in each site stops the deploy (exit code 1) if the build output contains `node_modules`, `.site-tests`, `playwright-report`, `test-results`, `*.spec.js` or `pages.yml`. `theme-sync.py` does not copy `node_modules` or test output.

## Change the page list

Edit `<site>/tests/pages.yml`. If a part of a page changes on each load, add a `mask:` with a CSS selector for that part.

## What the tests do not check

These problems occur only on the live site. The tests cannot find them:

- Proxy routing, language redirects and the Content Security Policy (`rhino3d.com-proxy`).
- CloudFront caching and S3 files that a deploy did not delete.
- TLS certificates.
- Images that were published as Git LFS pointer files.
- App Engine and api.mcneel.com pages (downloads, store, account).
