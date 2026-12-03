# Theme sync

`theme-sync.py` sends the changes of `rhino3d.com-theme` from rhino3d.com to developer.rhino3d.com and rhino3d.com-bongo. Do a sync approximately one time each month. See WWW-1645.

Make theme changes in rhino3d.com and run the script there. If you run it in one of the other sites, it copies the full theme of that site into rhino3d.com.

## What the script does

For each theme file, the script compares three versions: the file in rhino3d.com, the file in the other site, and the file at the last sync.

| The file changed | Result | In the report |
|---|---|---|
| only in rhino3d.com | The other site gets the new file. | counted as "copied or deleted" |
| only in the other site | The other site keeps its file. | "kept" |
| in both, in different lines | The script merges the two. | "merged" |
| in both, in the same lines | The file gets conflict markers. | "conflict" |

The script does not commit and does not push.

## Before you start

- The three repositories must be in the same parent folder, for example `~/dev/mcneel/`.
- rhino3d.com: use `master`, pulled and pushed, with no theme changes that are not committed. If there are such changes, the script stops.
- The other sites: pull them. A site that is behind origin, or that has theme changes that are not committed, is skipped.

## Procedure

Run the commands from the root folder of rhino3d.com.

1. Do a dry run. It writes nothing.

   ```sh
   python3 themes/rhino3d.com-theme/script/theme-sync.py --dry-run
   ```

2. Read the report. Make sure that no site was skipped.
3. Do the sync. Use the VSCode task **theme sync (DANGER)**, or this command:

   ```sh
   python3 themes/rhino3d.com-theme/script/theme-sync.py
   ```

4. If the report shows conflicts, open each file in the list, search for `<<<<<<<` and edit the file. VSCode shows buttons to accept one side.
5. Examine the "kept" and "merged" files. Make sure that each result is correct.
6. Test each site before you commit. Use the site tests (`../tests/README.md`) if the site has a `tests/pages.yml` file. If it does not, serve the site and examine the pages.
7. In each site, commit the theme together with `themes/rhino3d.com-theme.sync`. Then push.

## If a change breaks a site

Before you commit, put the file back in that site:

```sh
git checkout -- themes/rhino3d.com-theme/<file>
```

The next sync keeps your file ("kept"), until the file changes again in rhino3d.com. Then the script merges the two.

If a feature is for one site only, do not keep it in the theme. Put it in the `layouts/`, `assets/` or `i18n/` folder of the site. See "Features that only one site has" in `../README.md`.

## The record

`themes/rhino3d.com-theme.sync` is in each of the other sites. It contains the rhino3d.com commit of the last sync. The script writes it. Do not edit it.

- The commit must stay in `master` of rhino3d.com. Thus, do not run the sync from a branch that you will squash or rebase.
- A site that has no record gets a full copy of the theme. This overwrites all theme changes made in that site. To prevent this, give the rhino3d.com commit of the last sync:

  ```sh
  python3 themes/rhino3d.com-theme/script/theme-sync.py --base <commit>
  ```

## Start a Claude session for the sync

Open Claude Code in `~/dev/mcneel/rhino3d.com` and give this instruction:

> Sync the rhino3d.com theme to the other sites. Read `themes/rhino3d.com-theme/script/README.md` and do the procedure. Do the dry run first and show me the report. Do not commit or push.
