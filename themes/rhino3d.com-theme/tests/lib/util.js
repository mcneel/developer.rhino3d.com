// Small shared helpers: processes, git, folders, ports.
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const isWin = process.platform === 'win32';

// Run a command; resolves with exit code, combined output and wall time. Never rejects on exit code.
function run(cmd, args, { cwd, env, echo = false } = {}) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const child = spawn(cmd, args, { cwd, env: { ...process.env, ...env }, windowsHide: true });
    let output = '';
    const onData = (d) => {
      output += d;
      if (echo) process.stdout.write(d);
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output, ms: Date.now() - start }));
  });
}

// Run git synchronously; throws with git's message on failure.
function git(cwd, args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
}

function tryGit(cwd, args) {
  try { return git(cwd, args); } catch { return null; }
}

// Per-user cache for Hugo binaries, base worktrees and builds (kept out of the repos).
function cacheRoot() {
  if (process.env.SITE_TESTS_CACHE) return process.env.SITE_TESTS_CACHE;
  if (isWin) return path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'rhino3d-site-tests');
  return path.join(os.homedir(), '.cache', 'rhino3d-site-tests');
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

// Every file under root as posix-style relative paths.
function walk(root) {
  const out = [];
  const stack = [''];
  while (stack.length) {
    const rel = stack.pop();
    for (const ent of fs.readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${ent.name}` : ent.name;
      if (ent.isDirectory()) stack.push(r);
      else out.push(r);
    }
  }
  return out;
}

function mkdirp(p) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}

function fmtMs(ms) {
  return ms >= 10000 ? `${(ms / 1000).toFixed(0)} s` : `${(ms / 1000).toFixed(1)} s`;
}

const color = {
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};

function step(msg) {
  console.log(color.bold(`\n» ${msg}`));
}

module.exports = { isWin, run, git, tryGit, cacheRoot, freePort, walk, mkdirp, fmtMs, color, step };
