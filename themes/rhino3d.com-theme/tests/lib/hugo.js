// Find or download the exact Hugo version a site tree asks for.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { isWin, run, cacheRoot, mkdirp } = require('./util');

// Same source as the Launch tool: the "version:" line in .forestry/settings.yml.
function pinnedVersion(siteRoot) {
  const file = path.join(siteRoot, '.forestry', 'settings.yml');
  const m = fs.readFileSync(file, 'utf8').match(/^version:\s*([\d.]+)\s*$/m);
  if (!m) throw new Error(`No "version:" line in ${file}`);
  return m[1];
}

function versionOf(bin) {
  const r = spawnSync(bin, ['version'], { encoding: 'utf8', windowsHide: true });
  return r.status === 0 ? r.stdout.trim() : null;
}

function matches(bin, version) {
  const v = versionOf(bin);
  return !!v && v.includes(`v${version}-`) && v.includes('+extended');
}

function archiveName(version) {
  if (process.platform === 'darwin') return `hugo_extended_${version}_darwin-universal.tar.gz`;
  // amd64 also runs on Windows ARM through emulation; Hugo's arm64 Windows build is not "extended".
  if (isWin) return `hugo_extended_${version}_windows-amd64.zip`;
  return `hugo_extended_${version}_linux-amd64.tar.gz`;
}

// Returns a path to a Hugo binary of the given version (extended). Downloads to the cache if needed.
async function ensureHugo(version, siteRoot) {
  const exe = isWin ? 'hugo.exe' : 'hugo';
  const candidates = [path.join(siteRoot, exe), exe];
  for (const c of candidates) if (matches(c, version)) return c;

  const dir = path.join(cacheRoot(), 'hugo', version);
  const bin = path.join(dir, exe);
  if (fs.existsSync(bin) && matches(bin, version)) return bin;

  mkdirp(dir);
  const name = archiveName(version);
  const url = `https://github.com/gohugoio/hugo/releases/download/v${version}/${name}`;
  console.log(`  downloading Hugo ${version}: ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Hugo download failed (${res.status}): ${url}`);
  const archive = path.join(dir, name);
  fs.writeFileSync(archive, Buffer.from(await res.arrayBuffer()));
  const r = await run('tar', ['-xf', archive, '-C', dir]);
  fs.rmSync(archive, { force: true });
  if (r.code !== 0 || !matches(bin, version)) throw new Error(`Could not unpack Hugo ${version}: ${r.output}`);
  return bin;
}

module.exports = { pinnedVersion, ensureHugo, versionOf };
