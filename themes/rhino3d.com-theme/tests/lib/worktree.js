// Check out the "before" commit in a reusable git worktree outside the repo.
const fs = require('fs');
const path = require('path');
const { git, tryGit } = require('./util');

// Default base: where this branch left the default branch (equals HEAD when on the default branch).
function defaultBase(siteRoot) {
  const originHead = tryGit(siteRoot, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  const names = [originHead && originHead.replace(/^origin\//, ''), 'main', 'master'].filter(Boolean);
  for (const name of names) {
    if (tryGit(siteRoot, ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`])) {
      return { ref: name, sha: git(siteRoot, ['merge-base', 'HEAD', name]) };
    }
  }
  return { ref: 'HEAD', sha: git(siteRoot, ['rev-parse', 'HEAD']) };
}

function resolveRef(siteRoot, ref) {
  return git(siteRoot, ['rev-parse', '--verify', `${ref}^{commit}`]);
}

function prepareWorktree(siteRoot, sha, dir) {
  const valid = fs.existsSync(dir) && tryGit(dir, ['rev-parse', '--is-inside-work-tree']) === 'true';
  if (valid) {
    git(dir, ['checkout', '--quiet', '--detach', '--force', sha]);
    git(dir, ['clean', '-fdq']);
  } else {
    fs.rmSync(dir, { recursive: true, force: true });
    git(siteRoot, ['worktree', 'prune']);
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    git(siteRoot, ['worktree', 'add', '--detach', '--force', dir, sha]);
  }
}

// True when the working copy has no changes against sha (committed or not, untracked included).
function isSameAs(siteRoot, sha) {
  const head = git(siteRoot, ['rev-parse', 'HEAD']);
  const dirty = git(siteRoot, ['status', '--porcelain']);
  return head === sha && dirty === '';
}

module.exports = { defaultBase, resolveRef, prepareWorktree, isSameAs };
