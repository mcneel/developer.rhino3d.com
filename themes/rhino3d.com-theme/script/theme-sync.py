#!/usr/bin/env python3.10

# theme-sync.py - dan@mcneel.com
# created: December 3rd, 2021
# see: https://mcneel.myjetbrains.com/youtrack/issue/WWW-1645
#
# This script synchronizes the rhino3d.com theme from the site it is run in to the other sites that use it.
# It does a three-way merge for each file. The base of the merge is the theme at the commit of the last sync.
# The script records that commit in each other site, in themes/rhino3d.com-theme.sync. The result is:
#   - A file that changed only in this site is copied to the other site.
#   - A file that changed only in the other site stays as it is there.
#   - A file that changed in both sites is merged. If the merge fails, the file gets conflict markers.
# Text files that are different only in their line endings (CRLF or LF) are the same file for this script.
# A site that has no record gets a full copy of the theme. This overwrites all theme changes made in that site.
# The script does not commit anything. Review and test the changes, then commit them together with the record.
#
# Options:
#   --dry-run    Show what the sync would do. Do not write anything.
#   --base REV   For a site that has no record, use this commit of this site as the merge base.

import argparse
import subprocess
from subprocess import PIPE
import sys
import os
import shutil
import tempfile

# sites - sites must reside in folder that are parallel to each other. For example:
# /dev/mcneel/rhino3d.com
# /dev/mcneel/rhino3d.com-bongo
# are parallel to each other.
sites = ["rhino3d.com", "rhino3d.com-bongo", "developer.rhino3d.com"]

theme_folder = "themes/rhino3d.com-theme"

# The record is not in the theme folder, because each site has its own.
sync_record = "themes/rhino3d.com-theme.sync"

# colors for terminal reporting
class bcolors:
    HEADER = '\033[95m'
    OKBLUE = '\033[94m'
    OKGREEN = '\033[92m'
    WARNING = '\033[93m'
    FAIL = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'
    UNDERLINE = '\033[4m'


def print_warning_message(warning_message):
    warning_prefix = " warning: "
    print(bcolors.BOLD + bcolors.FAIL + warning_prefix.upper() + bcolors.ENDC + bcolors.FAIL + warning_message + bcolors.ENDC)


def print_error_message(error_message):
    error_prefix = " error: "
    print(bcolors.BOLD + bcolors.FAIL + error_prefix.upper() + bcolors.ENDC + bcolors.FAIL + error_message + bcolors.ENDC)


def print_ok_message(ok_message):
    ok_prefix = " ok: "
    print(bcolors.BOLD + bcolors.OKBLUE + ok_prefix.upper() + bcolors.ENDC + bcolors.OKBLUE + ok_message + bcolors.ENDC)


def print_file_list(files):
    for file in files:
        print("       " + file)


def git(repo_path, *args):
    """Run git in a repository. Returns the exit code and the output as bytes."""
    process = subprocess.run(['git', '-C', repo_path] + list(args), stdin=subprocess.DEVNULL, stdout=PIPE, stderr=PIPE)
    return process.returncode, process.stdout


def git_file_list(repo_path, *args):
    """Run a git command that lists files with -z. Returns the paths relative to the theme folder."""
    code, output = git(repo_path, *args)
    paths = [path for path in output.decode('utf-8').split('\0') if path]
    return set(path[len(theme_folder) + 1:] for path in paths if path.startswith(theme_folder + '/'))


def read_file(path):
    """Returns the content of a file as bytes, or None if there is no file."""
    try:
        with open(path, 'rb') as file:
            return file.read()
    except OSError:
        return None


def read_file_at_commit(repo_path, commit, theme_file):
    """Returns a theme file at a commit, in the form git writes to the working copy."""
    # --filters applies line endings and LFS, so the result can be compared with files on disk.
    code, output = git(repo_path, 'cat-file', '--filters', commit + ':' + theme_folder + '/' + theme_file)
    if code != 0:
        raise OSError("git could not read " + theme_file + " at " + commit)
    return output


def read_sync_record(site_path):
    """Returns the site and the commit of the last sync, or (None, None)."""
    values = {}
    try:
        with open(os.path.join(site_path, sync_record), encoding='utf-8') as file:
            for line in file:
                if '=' in line and not line.startswith('#'):
                    key, value = line.split('=', 1)
                    values[key.strip()] = value.strip()
    except OSError:
        pass
    return values.get('site'), values.get('commit')


def write_sync_record(site_path, source_site, commit):
    content = ('# Written by ' + theme_folder + '/script/theme-sync.py. Do not edit. Commit it together with the theme.\n'
               '# It is the commit of the theme that this site was last synchronized with.\n'
               'site = ' + source_site + '\n'
               'commit = ' + commit + '\n')
    path = os.path.join(site_path, sync_record)
    if read_file(path) != content.encode('utf-8'):
        with open(path, 'w', encoding='utf-8', newline='\n') as file:
            file.write(content)


def is_binary(*contents):
    return any(content is not None and b'\0' in content[:8000] for content in contents)


def same_content(content, other_content):
    """Returns True if two files are the same. Line endings are ignored in text files."""
    # A checkout can have line endings that are different from those git gives now; that is not a change.
    if content == other_content:
        return True
    if content is None or other_content is None or is_binary(content, other_content):
        return False
    return content.replace(b'\r\n', b'\n') == other_content.replace(b'\r\n', b'\n')


def with_line_endings_of(content, model_content):
    """Returns text content with the line endings that the model content has."""
    content = content.replace(b'\r\n', b'\n')
    return content.replace(b'\n', b'\r\n') if b'\r\n' in model_content else content


def copy_or_delete(source_path, target_path, theme_root):
    """Makes the target file the same as the source file. Deletes it if there is no source file."""
    if os.path.exists(source_path):
        os.makedirs(os.path.dirname(target_path), exist_ok=True)
        shutil.copy2(source_path, target_path)
    elif os.path.exists(target_path):
        os.remove(target_path)
        # git does not track empty folders; do not leave them behind.
        folder = os.path.dirname(target_path)
        while folder != theme_root and not os.listdir(folder):
            os.rmdir(folder)
            folder = os.path.dirname(folder)


def merge_file(target_content, base_content, source_content, target_label, source_label):
    """Three-way merge of text. Returns the merged content and the number of conflicts (-1 = git failed)."""
    folder = tempfile.mkdtemp()
    try:
        paths = []
        # All three get the line endings of the target, or each line would be a conflict.
        for name, content in (('target', target_content),
                              ('base', with_line_endings_of(base_content or b'', target_content)),
                              ('source', with_line_endings_of(source_content, target_content))):
            paths.append(os.path.join(folder, name))
            with open(paths[-1], 'wb') as file:
                file.write(content)
        process = subprocess.run(['git', 'merge-file', '-p',
                                  '-L', target_label, '-L', 'last sync', '-L', source_label] + paths,
                                 stdin=subprocess.DEVNULL, stdout=PIPE, stderr=PIPE)
    finally:
        shutil.rmtree(folder, ignore_errors=True)
    if process.returncode < 0 or process.returncode > 127:
        return None, -1
    return process.stdout, process.returncode


def main():
    parser = argparse.ArgumentParser(description="Synchronize the rhino3d.com theme from this site to the other sites.")
    parser.add_argument('--dry-run', action='store_true', help="show what the sync would do; do not write anything")
    parser.add_argument('--base', metavar='REV', help="for a site that has no record, use this commit of this site as the merge base")
    options = parser.parse_args()

    # Figure out which of the sites we're running in
    print("Checking which site this script is running in...")
    script_folder = os.path.dirname(os.path.abspath(__file__))
    site_root_folder_path = os.path.abspath(os.path.join(script_folder, "..", "..", ".."))
    site_root_folder = os.path.basename(site_root_folder_path)
    root_folder_path = os.path.abspath(os.path.join(site_root_folder_path, ".."))

    running_in_site = ""
    if site_root_folder in sites:
        running_in_site = site_root_folder
        print_ok_message("This script is running in " + running_in_site)
    else:
        print_error_message("You appear to be running this script in a site that is not yet supported.")
        sys.exit(1)

    # Check to make sure the other sites exist
    print("Checking for other sites...")
    for site in sites:
        if running_in_site == site:
            continue

        site_to_check_path = os.path.abspath(os.path.join(root_folder_path, site))

        if os.path.exists(site_to_check_path):
            print_ok_message("Found " + site)
        else:
            print_error_message("Could not find " + site + ". Did you clone it? It needs to be a folder parallel to that which you are working in.")
            sys.exit(1)

    # The record names a commit, so the theme on disk must be the committed theme.
    code, source_status = git(site_root_folder_path, 'status', '--porcelain', '--', theme_folder)
    if code != 0 or source_status.strip():
        if not options.dry_run:
            print_error_message("The theme in " + running_in_site + " has changes that are not committed. Commit or discard them, then run this again.")
            sys.exit(1)
        print_warning_message("The theme in " + running_in_site + " has changes that are not committed. Only a dry run is possible.")

    # The last commit that changed the theme, so that the record changes only when the theme does.
    code, source_commit = git(site_root_folder_path, 'log', '-1', '--format=%H', '--', theme_folder)
    source_commit = source_commit.decode('utf-8').strip()
    source_theme_path = os.path.join(site_root_folder_path, *theme_folder.split('/'))
    source_files = git_file_list(site_root_folder_path, 'ls-files', '-z', '--', theme_folder)

    if options.base:
        code, base_option = git(site_root_folder_path, 'rev-parse', '--verify', '--quiet', options.base + '^{commit}')
        if code != 0:
            print_error_message("--base " + options.base + " is not a commit in " + running_in_site + ".")
            sys.exit(1)
        options.base = base_option.decode('utf-8').strip()

    # Synchronize the rhino3d.com-theme
    changes_were_made = False
    conflicts_were_found = False
    print("Synchronizing theme in other sites..." + (" (dry run: nothing is written)" if options.dry_run else ""))

    for site in sites:
        if running_in_site == site:
            continue

        target_site_path = os.path.abspath(os.path.join(root_folder_path, site))
        target_theme_path = os.path.join(target_site_path, *theme_folder.split('/'))

        # Check to see if the remote origin has changes that need to be pulled
        git(target_site_path, 'remote', 'update')
        code, git_status = git(target_site_path, 'status', '-uno')
        if not 'Your branch is up to date with' in str(git_status):
            print_warning_message(site + " is not up-to-date with origin. Skipping.")
            continue

        # Check if there are changes in the theme - if so, bail
        code, git_status = git(target_site_path, 'status', '--porcelain', '--', theme_folder, sync_record)
        if code != 0 or git_status.strip():
            print_warning_message(site + " contains theme changes that are not committed. Skipping.")
            continue

        # Find the merge base
        record_site, base_commit = read_sync_record(target_site_path)
        if record_site != running_in_site:
            base_commit = options.base
        if base_commit and git(site_root_folder_path, 'cat-file', '-e', base_commit + '^{commit}')[0] != 0:
            print_error_message(site + " was last synchronized with commit " + base_commit + ", which is not in " + running_in_site + ". Skipping.")
            continue

        if base_commit:
            base_files = git_file_list(site_root_folder_path, 'ls-tree', '-r', '-z', '--name-only', base_commit, '--', theme_folder)
            changed_in_source = git_file_list(site_root_folder_path, 'diff', '--name-only', '--no-renames', '-z', base_commit, 'HEAD', '--', theme_folder)
        else:
            print_warning_message(site + " has no record of its last sync. Copying the full theme; this overwrites all theme changes made in " + site + ".")

        target_files = git_file_list(target_site_path, 'ls-files', '-z', '--', theme_folder)

        copied = []     # changed only in the source
        kept = []       # changed only in the target
        merged = []     # changed in both, merged with no conflict
        conflicts = []  # changed in both, needs a person

        for theme_file in sorted(source_files | target_files):
            source_path = os.path.join(source_theme_path, *theme_file.split('/'))
            target_path = os.path.join(target_theme_path, *theme_file.split('/'))
            source_content = read_file(source_path) if theme_file in source_files else None
            target_content = read_file(target_path) if theme_file in target_files else None

            if same_content(source_content, target_content):
                continue

            if not base_commit:
                copied.append(theme_file)
                if not options.dry_run:
                    copy_or_delete(source_path, target_path, target_theme_path)
                continue

            if theme_file not in changed_in_source:
                kept.append(theme_file)
                continue

            try:
                base_content = read_file_at_commit(site_root_folder_path, base_commit, theme_file) if theme_file in base_files else None
            except OSError as e:
                conflicts.append(theme_file + " - " + str(e) + "; left as it is in " + site)
                continue

            if same_content(target_content, base_content):
                copied.append(theme_file)
                if not options.dry_run:
                    copy_or_delete(source_path, target_path, target_theme_path)
            elif source_content is None:
                conflicts.append(theme_file + " - deleted in " + running_in_site + ", changed in " + site + "; kept")
            elif target_content is None:
                conflicts.append(theme_file + " - changed in " + running_in_site + ", deleted in " + site + "; left deleted")
            elif is_binary(source_content, target_content, base_content):
                conflicts.append(theme_file + " - binary file changed in both; took the one from " + running_in_site)
                if not options.dry_run:
                    copy_or_delete(source_path, target_path, target_theme_path)
            else:
                merged_content, conflict_count = merge_file(target_content, base_content, source_content, site, running_in_site)
                if conflict_count < 0:
                    conflicts.append(theme_file + " - git merge-file failed; left as it is in " + site)
                    continue
                if conflict_count == 0:
                    merged.append(theme_file)
                else:
                    conflicts.append(theme_file + " - changed in both; search the file for <<<<<<< and edit it")
                if not options.dry_run and merged_content != target_content:
                    with open(target_path, 'wb') as file:
                        file.write(merged_content)

        if not options.dry_run:
            write_sync_record(target_site_path, running_in_site, source_commit)

            # Check to make sure each site contains the /static/scss/_site-override.scss file
            path_to_site_scss_path = os.path.abspath(os.path.join(target_site_path, "static", "scss"))
            path_to_site_scss_overrides_path = os.path.abspath(os.path.join(path_to_site_scss_path, "_site-override.scss"))
            if not os.path.exists(path_to_site_scss_overrides_path):
                print_warning_message(path_to_site_scss_overrides_path + ' does not exist. Creating it now...')
                if not os.path.exists(path_to_site_scss_path):
                    os.makedirs(path_to_site_scss_path)
                overrides_file = open(path_to_site_scss_overrides_path, "w")
                overrides_content = '/* DO NOT DELETE THIS FILE - even if empty - as it contains the site-specific scss overrides (if any) used by the rhino3d.com-theme and gets compiled in by the theme. */'
                overrides_file.write(overrides_content)
                overrides_file.close()

        # Report
        if kept:
            print_warning_message(site + ": " + str(len(kept)) + " file(s) kept, because they changed only in " + site + ":")
            print_file_list(kept)
        if merged:
            print_ok_message(site + ": " + str(len(merged)) + " file(s) changed in both sites and merged with no conflict:")
            print_file_list(merged)
        if conflicts:
            conflicts_were_found = True
            print_error_message(site + ": " + str(len(conflicts)) + " conflict(s) to resolve by hand:")
            print_file_list(conflicts)

        if copied or merged or conflicts:
            changes_were_made = True
            print_ok_message(site + "'s theme/rhino3d.com theme updated: " + str(len(copied)) + " file(s) copied or deleted, "
                             + str(len(merged)) + " merged, " + str(len(kept)) + " kept, " + str(len(conflicts)) + " conflict(s).")
        else:
            print_ok_message(site + " was already in sync. No changes were made.")

    if options.dry_run:
        print("DONE: dry run finished. Nothing was written.")
    elif conflicts_were_found:
        print_warning_message("DONE: theme synchronization finished with conflicts and without commiting changes. Resolve the conflicts, then review changes and commit/push or revert the changes.")
    elif changes_were_made:
        print_warning_message("DONE: theme synchronization finished without commiting changes. Please review changes and commit/push or revert the changes.")
    else:
        print("DONE: theme synchronization done. No changes were made (themes were already in sync or skipped)")

    sys.exit(0)


if __name__ == "__main__":
    main()
