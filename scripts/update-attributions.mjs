#!/usr/bin/env node
// Keeps the Calico Open Source third-party attribution reports in step with
// each version's latest release.
//
// For each calico_versioned_docs/version-X.Y tree:
//   1. Read the latest release tag (for example v3.33.1) from releases.json.
//   2. Find the FOSSA scan to use. FOSSA scans merges to calico release
//      branches, but usually not the release commit itself. So use the tag
//      commit if FOSSA scanned it, or else the newest scanned commit before it.
//   3. If that scan is older than the tag, make sure no dependency file changed
//      between them. If one did, the scan doesn't match the release, so report
//      a problem instead of downloading.
//   4. If the current report was built from a different commit, download the
//      report for the chosen scan and replace
//      static/calico/X.Y/licenses/third-party-attributions.html.
//
// Usage: node scripts/update-attributions.mjs [--dry-run]
//
// Needs FOSSA_API_KEY (a full key; the script only reads from FOSSA).
// GH_TOKEN or GITHUB_TOKEN avoids GitHub API rate limits.
//
// Prints a Markdown summary and writes it to $ATTRIBUTIONS_SUMMARY (default: a
// file in the system temp directory). Exit codes:
//   0  every report is current, or reports were updated
//   2  at least one version needs a person to look, or an API call failed
//      (see the summary)
//   3  FOSSA_API_KEY is missing
// Any other code means the script crashed.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'projectcalico/calico';
const FOSSA_PROJECT = 'custom+6249/git@github.com:projectcalico/calico.git';
const MAX_ANCESTORS = 100;
const DRY_RUN = process.argv.includes('--dry-run');
const SUMMARY_FILE = process.env.ATTRIBUTIONS_SUMMARY || path.join(os.tmpdir(), 'attributions-summary.md');

// Files that can change which third-party packages a release contains.
const DEPENDENCY_FILE = new RegExp(
  [
    '(^|/)go\\.(mod|sum|work|work\\.sum)$',
    '(^|/)vendor/',
    '(^|/)package(-lock)?\\.json$',
    '(^|/)(yarn|pnpm-lock)\\.(lock|yaml)$',
    '(^|/)requirements[^/]*\\.txt$',
    '(^|/)(setup\\.(py|cfg)|pyproject\\.toml|Pipfile(\\.lock)?|poetry\\.lock)$',
    '(^|/)Cargo\\.(toml|lock)$',
    '(^|/)Gemfile(\\.lock)?$',
    '(^|/)(pom\\.xml|build\\.gradle(\\.kts)?)$',
    '\\.csproj$',
    '(^|/)\\.fossa\\.ya?ml$',
  ].join('|')
);

const fossaKey = process.env.FOSSA_API_KEY;
const ghToken = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
if (!fossaKey) {
  console.error('FOSSA_API_KEY is not set or is empty.');
  process.exit(3);
}

async function github(apiPath) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/${apiPath}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      ...(ghToken ? { Authorization: `Bearer ${ghToken}` } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub API returned ${res.status} for ${apiPath}`);
  return res.json();
}

function fossaUrl(sha, prefix = 'api') {
  const locator = encodeURIComponent(`${FOSSA_PROJECT}$${sha}`);
  return `https://app.fossa.com/${prefix}/revisions/${locator}`;
}

// The revision endpoint returns 404 for a commit FOSSA never scanned. The FOSSA
// CLI uses the same endpoint.
async function fossaHasScan(sha) {
  const res = await fetch(fossaUrl(sha), { headers: { Authorization: `Bearer ${fossaKey}` } });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`FOSSA API returned ${res.status} for ${sha}`);
  const body = await res.json();
  return body.resolved !== false;
}

async function fossaReport(sha) {
  const res = await fetch(`${fossaUrl(sha, 'api/v2')}/attribution/full/HTML`, {
    headers: { Authorization: `Bearer ${fossaKey}` },
    signal: AbortSignal.timeout(10 * 60 * 1000),
  });
  if (!res.ok) throw new Error(`FOSSA report download returned ${res.status} for ${sha}`);
  const html = await res.text();
  if (reportRevision(html) !== sha) throw new Error(`downloaded report does not name revision ${sha}`);
  return html;
}

function reportRevision(html) {
  // FOSSA prints "Revision" followed by the full commit SHA in the report header.
  const m = html.match(/Revision[\s\S]{0,500}?\b([0-9a-f]{40})\b/);
  return m ? m[1] : null;
}

// The tag commit if FOSSA scanned it, or else the newest scanned commit before it.
// Checks commits in batches, newest first.
async function findScan(tag) {
  const commits = await github(`commits?sha=${tag}&per_page=${MAX_ANCESTORS}`);
  const BATCH = 10;
  for (let start = 0; start < commits.length; start += BATCH) {
    const batch = commits.slice(start, start + BATCH);
    const scanned = await Promise.all(batch.map((c) => fossaHasScan(c.sha)));
    const i = scanned.indexOf(true);
    if (i !== -1) return { sha: batch[i].sha, behind: start + i };
  }
  return null;
}

async function dependencyChanges(fromSha, tag) {
  const cmp = await github(`compare/${fromSha}...${tag}`);
  if (cmp.files?.length >= 300) return ['(more than 300 files changed; check by hand)'];
  return (cmp.files ?? []).map((f) => f.filename).filter((f) => DEPENDENCY_FILE.test(f));
}

function versions() {
  return fs
    .readdirSync(path.join(ROOT, 'calico_versioned_docs'))
    .filter((d) => /^version-\d+\.\d+$/.test(d))
    .map((d) => d.replace('version-', ''))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

const short = (sha) => (sha ? `\`${sha.slice(0, 12)}\`` : '-');
const rows = [];
let problems = 0;
let updated = 0;

for (const v of versions()) {
  const reportPath = path.join(ROOT, 'static', 'calico', v, 'licenses', 'third-party-attributions.html');
  const current = fs.existsSync(reportPath) ? reportRevision(fs.readFileSync(reportPath, 'utf8')) : null;
  const row = { v, tag: '?', current, scan: null, status: '' };
  rows.push(row);

  try {
    const releases = JSON.parse(
      fs.readFileSync(path.join(ROOT, 'calico_versioned_docs', `version-${v}`, 'releases.json'), 'utf8')
    );
    const tag = releases.find((r) => r.title !== 'master')?.title;
    if (!tag) throw new Error('no release in releases.json');
    row.tag = tag;
    const scan = await findScan(tag);
    if (!scan) {
      row.status = `needs a person: no FOSSA scan in the ${MAX_ANCESTORS} commits up to ${tag}`;
      problems++;
      continue;
    }
    row.scan = scan.sha;
    const where = scan.behind === 0 ? 'tag commit' : `${scan.behind} commit${scan.behind === 1 ? '' : 's'} before tag`;

    if (scan.behind > 0) {
      const changed = await dependencyChanges(scan.sha, tag);
      if (changed.length) {
        row.status = `needs a person: newest scan is ${where}, and dependency files changed after it: ${changed.join(', ')}`;
        problems++;
        continue;
      }
    }

    if (current === scan.sha) {
      row.status = `current (${where})`;
      continue;
    }
    if (DRY_RUN) {
      row.status = `would update (${where})`;
      continue;
    }
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, await fossaReport(scan.sha));
    row.status = `updated (${where})`;
    updated++;
  } catch (err) {
    console.error(`${v}: ${err.message}`);
    row.status = `error: ${err.message}`;
    problems++;
  }
}

const lines = [
  '| Version | Latest release | Report was built from | Report now built from | Result |',
  '| --- | --- | --- | --- | --- |',
  ...rows.map((r) => `| ${r.v} | ${r.tag} | ${short(r.current)} | ${short(r.scan)} | ${r.status} |`),
];
fs.writeFileSync(SUMMARY_FILE, lines.join('\n') + '\n');
console.log(lines.join('\n'));
console.log(`\n${updated} updated, ${problems} need a person.`);

process.exit(problems ? 2 : 0);
