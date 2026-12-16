#!/usr/bin/env node
/**
 * CREW DevOps agent — daily heartbeat.
 *
 * One run answers: is production serving, is the API healthy *and* ready
 * (database + Redis reachable), are the certificates valid, did CI and the
 * last deploy actually succeed, are the scheduled workflows still firing,
 * and has the repo drifted from its own documentation or examples?
 *
 * Every check is independent and fail-soft: a dead API still produces a
 * report that lists the other checks. Zero dependencies, Node 20+.
 *
 *   node scripts/devops/heartbeat.mjs                 # human summary + files
 *   node scripts/devops/heartbeat.mjs --json          # machine output on stdout
 *   node scripts/devops/heartbeat.mjs --no-network    # only repo-local checks
 *   node scripts/devops/heartbeat.mjs --audit         # include npm audit
 *   node scripts/devops/heartbeat.mjs --discord       # Discord webhook payload
 *
 * Exit codes: 0 = all good or advisory only, 1 = at least one FAIL.
 *
 * Environment (all optional; defaults target production):
 *   STOREFRONT_URL, API_URL, GITHUB_TOKEN (+ GITHUB_REPOSITORY), TARGET_ENV
 *   DEVOPS_REPORT_DIR (default reports/devops)
 *   HEARTBEAT_MAX_LATENCY_MS, HEARTBEAT_MIN_CERT_DAYS
 */

import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import tls from 'node:tls';

const args = new Set(process.argv.slice(2));
const JSON_ONLY = args.has('--json');
const DISCORD_ONLY = args.has('--discord');
const NO_NETWORK = args.has('--no-network');
const WITH_AUDIT = args.has('--audit');

// `--from <report.json>` re-renders an existing run (used by the workflow to
// build the Discord message and the issue body from the same report) instead
// of probing production a second time.
const rawArgs = process.argv.slice(2);
const fromIndex = rawArgs.indexOf('--from');
const FROM = fromIndex >= 0 ? rawArgs[fromIndex + 1] : null;

const ENV = process.env.TARGET_ENV || 'production';
const STOREFRONT = (process.env.STOREFRONT_URL || 'https://crewww-storefront.crewww-storefront.workers.dev').replace(/\/+$/, '');
const API = (process.env.API_URL || 'https://crewww-api-production.up.railway.app').replace(/\/+$/, '');
const REPO = process.env.GITHUB_REPOSITORY || '';
const GH_TOKEN = process.env.GITHUB_TOKEN || '';
const REPORT_DIR = process.env.DEVOPS_REPORT_DIR || path.join('reports', 'devops');
const MAX_LATENCY_MS = Number(process.env.HEARTBEAT_MAX_LATENCY_MS || 4000);
const MIN_CERT_DAYS = Number(process.env.HEARTBEAT_MIN_CERT_DAYS || 14);

const results = [];

function record(id, title, status, detail, extra = {}) {
  results.push({ id, title, status, detail, ...extra });
}

async function check(id, title, fn) {
  const started = Date.now();
  try {
    const outcome = (await fn()) || {};
    record(id, title, outcome.status || 'ok', outcome.detail || 'ok', {
      ms: Date.now() - started,
      ...(outcome.extra || {}),
    });
  } catch (error) {
    record(id, title, 'fail', error?.message || String(error), { ms: Date.now() - started });
  }
}

/* ------------------------------------------------------------------ HTTP */

async function probe(url, { accept = 'application/json,text/html', timeoutMs = 15000 } = {}) {
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': 'CREW-DevOps-Heartbeat/1.0', Accept: accept },
    });
    const body = await response.text().catch(() => '');
    return {
      url,
      statusCode: response.status,
      ok: response.status >= 200 && response.status < 400,
      latencyMs: Date.now() - started,
      body: body.slice(0, 500),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function checkEndpoint(id, title, url, { expect = 'json', ready = false } = {}) {
  await check(id, title, async () => {
    let res;
    try {
      res = await probe(url, { accept: expect === 'json' ? 'application/json' : 'text/html,application/xhtml+xml' });
    } catch (error) {
      return { status: 'fail', detail: `${url} unreachable: ${error.message}` };
    }
    const extra = { endpoint: url, statusCode: res.statusCode, latencyMs: res.latencyMs };
    if (!res.ok) {
      // /api/ready answering 503 is a dependency outage, not a network blip.
      return { status: 'fail', detail: `${url} -> HTTP ${res.statusCode}`, extra };
    }
    if (ready) {
      let parsed = null;
      try {
        parsed = JSON.parse(res.body);
      } catch {
        /* not JSON; the status code is still the signal */
      }
      const state = parsed?.status || 'unknown';
      if (state !== 'ready' && state !== 'healthy') {
        return { status: 'fail', detail: `${url} reports "${state}" (DB/Redis not ready)`, extra };
      }
    }
    if (res.latencyMs > MAX_LATENCY_MS) {
      return {
        status: 'warn',
        detail: `${url} answered ${res.statusCode} but took ${res.latencyMs}ms (> ${MAX_LATENCY_MS}ms)`,
        extra,
      };
    }
    return { status: 'ok', detail: `${url} -> HTTP ${res.statusCode} in ${res.latencyMs}ms`, extra };
  });
}

/* ------------------------------------------------------------------- TLS */

function certificateDays(hostname) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host: hostname, port: 443, servername: hostname, timeout: 10000 }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      if (!cert || !cert.valid_to) return reject(new Error('no certificate presented'));
      resolve({
        validTo: cert.valid_to,
        days: Math.round((new Date(cert.valid_to).getTime() - Date.now()) / 86_400_000),
      });
    });
    socket.on('timeout', () => {
      socket.destroy();
      reject(new Error('TLS handshake timed out'));
    });
    socket.on('error', (error) => reject(error));
  });
}

/* ---------------------------------------------------------------- GitHub */

function ghHeaders() {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(GH_TOKEN ? { Authorization: `Bearer ${GH_TOKEN}` } : {}),
  };
}

async function gh(pathname) {
  if (!REPO) throw new Error('GITHUB_REPOSITORY is not set');
  const response = await fetch(`https://api.github.com/repos/${REPO}${pathname}`, {
    headers: ghHeaders(),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`GitHub API ${pathname} -> HTTP ${response.status}`);
  return response.json();
}

/** Start a workflow by hand; true when GitHub accepted it. */
async function kick(file) {
  if (!GH_TOKEN) return false;
  const response = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${file}/dispatches`, {
    method: 'POST',
    headers: { ...ghHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ ref: 'main' }),
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  return Boolean(response?.ok);
}

/* --------------------------------------------------------- repo-local drift */

async function fileText(file) {
  try {
    return await readFile(file, 'utf8');
  } catch {
    return null;
  }
}

function envKeys(text) {
  if (!text) return null;
  return new Set(
    text
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z][A-Z0-9_]*)=/)?.[1])
      .filter(Boolean),
  );
}

async function listFiles(dir, filter) {
  try {
    return (await readdir(dir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && filter(entry.name))
      .map((entry) => path.join(dir, entry.name));
  } catch {
    return [];
  }
}

/**
 * A step-level `if: env.X` only sees *job-level* env, so a condition written
 * that way can never be true — the alerts silently never fire. Catch it.
 */
async function findDeadStepConditions() {
  const files = await listFiles('.github/workflows', (name) => /\.ya?ml$/.test(name));
  const dead = [];
  for (const file of files) {
    const text = await fileText(file);
    if (!text) continue;
    const lines = text.split(/\r?\n/);

    // env declared at workflow level (2-space keys) or job level (6-space
    // keys) is visible to a step-level `if`; env declared on the step itself
    // (8-space keys) is not.
    const topLevelEnv = new Set();
    const jobEnv = new Map();
    let inJobs = false;
    let job = null;
    let inSteps = false;
    let collecting = null;

    for (const line of lines) {
      if (/^jobs:\s*$/.test(line)) {
        inJobs = true;
        collecting = null;
        continue;
      }
      if (!inJobs) {
        if (/^env:\s*$/.test(line)) collecting = topLevelEnv;
        else if (collecting) {
          const key = line.match(/^ {2}([A-Za-z_][A-Za-z0-9_]*):/);
          if (key) collecting.add(key[1]);
          else if (line.trim()) collecting = null;
        }
        continue;
      }
      const jobMatch = line.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
      if (jobMatch) {
        job = jobMatch[1];
        inSteps = false;
        collecting = null;
        continue;
      }
      if (!job) continue;
      if (/^ {4}env:\s*$/.test(line)) {
        collecting = jobEnv.get(job) || new Set();
        jobEnv.set(job, collecting);
        continue;
      }
      if (/^ {4}steps:\s*$/.test(line)) {
        inSteps = true;
        collecting = null;
        continue;
      }
      if (collecting) {
        const key = line.match(/^ {6}([A-Za-z_][A-Za-z0-9_]*):/);
        if (key) collecting.add(key[1]);
        else if (/^ {4}\S/.test(line)) collecting = null;
        continue;
      }
    }

    // Second pass: the steps themselves.
    job = null;
    inSteps = false;
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      if (!inJobs) {
        if (/^jobs:\s*$/.test(line)) inJobs = true;
        continue;
      }
      const jobMatch = line.match(/^ {2}([A-Za-z0-9_-]+):\s*$/);
      if (jobMatch) {
        job = jobMatch[1];
        inSteps = false;
        continue;
      }
      if (/^ {4}steps:\s*$/.test(line)) inSteps = true;
      if (!inSteps || !/^ {6}- /.test(line)) continue;

      // New step: find its `if:` within the next few lines.
      const window = lines.slice(i, i + 12).join('\n');
      const ifLine = window.match(/^\s+-?\s*if:\s*(.+)$/m);
      if (!ifLine) continue;
      for (const match of ifLine[1].matchAll(/\benv\.([A-Za-z_][A-Za-z0-9_]*)/g)) {
        const name = match[1];
        if (topLevelEnv.has(name) || jobEnv.get(job)?.has(name)) continue;
        const step = window.match(/^\s*-?\s*name:\s*(.+)$/m)?.[1] || 'unnamed step';
        dead.push({
          file,
          job,
          step: step.trim(),
          condition: `env.${name}`,
          hint: `a step-level \`if\` cannot read env set on the step itself`,
        });
      }
    }
  }
  return dead;
}

/** Markdown that tells people to run npm scripts that do not exist. */
async function findMissingNpmScripts() {
  const pkg = JSON.parse((await fileText('package.json')) || '{}');
  const defined = new Set(Object.keys(pkg.scripts || {}));
  const docs = [
    ...(await listFiles('docs', (name) => name.endsWith('.md'))),
    'MONITORING.md',
    'OPERATIONS.md',
    'README.md',
    'DEPLOYMENT.md',
  ];
  const missing = new Map();
  for (const file of docs) {
    const text = await fileText(file);
    if (!text) continue;
    for (const match of text.matchAll(/npm run ([a-z][\w:-]*)/g)) {
      const script = match[1];
      if (!defined.has(script)) {
        if (!missing.has(script)) missing.set(script, new Set());
        missing.get(script).add(file);
      }
    }
  }
  return [...missing].map(([script, files]) => ({ script, files: [...files] }));
}

/* -------------------------------------------------------------------- main */

async function main() {
  if (FROM) {
    const summary = JSON.parse(await readFile(FROM, 'utf8'));
    if (DISCORD_ONLY) process.stdout.write(`${JSON.stringify(discordPayload(summary))}\n`);
    else if (JSON_ONLY) process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    else process.stdout.write(`${renderMarkdown(summary)}\n`);
    process.exit(summary.counts?.fail > 0 ? 1 : 0);
  }

  const startedAt = new Date();

  /* ---------- production probes ---------- */
  if (!NO_NETWORK) {
    await checkEndpoint('storefront-home', 'Storefront home page', `${STOREFRONT}/`, { expect: 'html' });
    await checkEndpoint('storefront-shop', 'Storefront shop page', `${STOREFRONT}/shop`, { expect: 'html' });
    await checkEndpoint('api-health', 'API liveness', `${API}/api/health`);
    await checkEndpoint('api-ready', 'API readiness (database + Redis)', `${API}/api/ready`, { ready: true });

    await check('edge-watch', 'Five-minute watch on Cloudflare', async () => {
      const res = await probe(`${STOREFRONT}/api/edge-status`);
      const last = res.ok ? JSON.parse(res.body) : {};
      if (!last.checkedAt) return { status: 'fail', detail: `no check recorded (HTTP ${res.statusCode})` };
      const minutes = Math.round((Date.now() - new Date(last.checkedAt).getTime()) / 60000);
      if (minutes > 20) return { status: 'fail', detail: `last checked ${minutes} min ago (expected every 5)` };
      if (!last.ok) return { status: 'fail', detail: `it sees the shop down: pages ${last.site?.detail}, API ${last.api?.detail}` };
      if (!last.alerts) return { status: 'warn', detail: `checked ${minutes} min ago, but no Discord webhook is set, so nobody would be told of an outage` };
      return { status: 'ok', detail: `checked ${minutes} min ago` };
    });

    for (const [id, label, url] of [
      ['tls-storefront', 'Storefront certificate', STOREFRONT],
      ['tls-api', 'API certificate', API],
    ]) {
      await check(id, label, async () => {
        const host = new URL(url).hostname;
        const { days, validTo } = await certificateDays(host);
        const detail = `${host} valid until ${validTo} (${days} days)`;
        if (days <= 7) return { status: 'fail', detail: `expires in ${days} days — renew now` };
        if (days <= MIN_CERT_DAYS) return { status: 'warn', detail };
        return { status: 'ok', detail };
      });
    }
  }

  /* ---------- delivery pipeline ---------- */
  if (!NO_NETWORK && REPO) {
    await check('ci-main', 'CI on main', async () => {
      const runs = await gh('/actions/runs?branch=main&event=push&per_page=10');
      const ci = runs.workflow_runs.find((run) => run.name === 'CI');
      if (!ci) return { status: 'warn', detail: 'no CI run found on main' };
      const age = Math.round((Date.now() - new Date(ci.created_at).getTime()) / 3_600_000);
      const extra = { url: ci.html_url, sha: ci.head_sha?.slice(0, 7), ageHours: age };
      if (ci.conclusion === 'failure') {
        return { status: 'fail', detail: `latest CI run failed ${age}h ago (${ci.head_sha?.slice(0, 7)})`, extra };
      }
      if (ci.conclusion === null) return { status: 'warn', detail: 'CI is still running', extra };
      return { status: 'ok', detail: `${ci.conclusion} ${age}h ago (${ci.head_sha?.slice(0, 7)})`, extra };
    });

    await check('deploy-main', 'Production deploy on main', async () => {
      const runs = await gh('/actions/runs?branch=main&per_page=20');
      const deploy = runs.workflow_runs.find((run) => run.name === 'Deploy');
      if (!deploy) return { status: 'warn', detail: 'no Deploy run found (secrets may be unset)' };
      const age = Math.round((Date.now() - new Date(deploy.created_at).getTime()) / 3_600_000);
      const extra = { url: deploy.html_url, sha: deploy.head_sha?.slice(0, 7), ageHours: age };
      if (deploy.conclusion === 'failure') {
        return { status: 'fail', detail: `latest Deploy failed ${age}h ago`, extra };
      }
      if (deploy.conclusion === 'skipped' || deploy.conclusion === 'cancelled') {
        return { status: 'warn', detail: `latest Deploy was ${deploy.conclusion} — nothing shipped`, extra };
      }
      return { status: 'ok', detail: `${deploy.conclusion} ${age}h ago (${deploy.head_sha?.slice(0, 7)})`, extra };
    });

    await check('deploy-drift', 'Deployed commit vs main HEAD', async () => {
      const [branch, runs] = await Promise.all([
        gh('/branches/main'),
        gh('/actions/runs?branch=main&status=success&per_page=30'),
      ]);
      const head = branch.commit.sha;
      const deploy = runs.workflow_runs.find((run) => run.name === 'Deploy');
      if (!deploy) return { status: 'warn', detail: 'no successful Deploy run to compare' };
      if (deploy.head_sha === head) return { status: 'ok', detail: `main HEAD ${head.slice(0, 7)} is deployed` };
      const behind = await gh(`/compare/${deploy.head_sha}...${head}`);
      const count = behind.ahead_by ?? 0;
      const detail = `main is ${count} commit(s) ahead of the deployed ${deploy.head_sha.slice(0, 7)}`;
      return { status: count > 5 ? 'warn' : 'ok', detail };
    });

    await check('scheduled-liveness', 'Scheduled workflows still firing', async () => {
      // GitHub starts schedules hours late under load and disables them after
      // 60 days without a commit. The up/down watch doesn't depend on it
      // (edge-watch above); these heavier checks do, so one that has slipped
      // is started from here, and a day of silence is a failure.
      const expected = [
        { name: 'Uptime watch', file: 'uptime.yml', slipped: 6 },
        { name: 'Health & Performance Monitoring', file: 'monitor-health.yml', slipped: 12 },
      ];
      const notes = [];
      let status = 'ok';
      for (const { name, file, slipped } of expected) {
        const { workflow_runs: runs } = await gh(`/actions/workflows/${file}/runs?branch=main&per_page=1`);
        const idle = runs[0] ? Math.round((Date.now() - new Date(runs[0].created_at).getTime()) / 3_600_000) : Infinity;
        if (idle <= slipped) continue;
        const started = await kick(file);
        notes.push(`${name}: last run ${idle}h ago${started ? ', started again' : ''}`);
        status = idle > 26 || !started ? 'fail' : status === 'fail' ? 'fail' : 'warn';
      }
      return { status, detail: notes.join('; ') || `${expected.length} scheduled workflows are firing` };
    });

    await check('failed-runs-24h', 'Failed runs in the last 24 hours', async () => {
      const runs = await gh('/actions/runs?per_page=50&status=failure');
      const cutoff = Date.now() - 24 * 3_600_000;
      const recent = runs.workflow_runs.filter((run) => new Date(run.created_at).getTime() > cutoff);
      if (!recent.length) return { status: 'ok', detail: 'no failed runs' };
      const names = [...new Set(recent.map((run) => run.name))].join(', ');
      return {
        status: 'warn',
        detail: `${recent.length} failed run(s) in 24h: ${names}`,
        extra: { urls: recent.slice(0, 3).map((run) => run.html_url) },
      };
    });
  } else if (!NO_NETWORK) {
    record('github', 'GitHub pipeline', 'warn', 'GITHUB_TOKEN/GITHUB_REPOSITORY not set — pipeline checks skipped');
  }

  /* ---------- repo hygiene ---------- */
  await check('workflow-conditions', 'Workflow alert conditions are reachable', async () => {
    const dead = await findDeadStepConditions();
    if (!dead.length) return { status: 'ok', detail: 'no unreachable env conditions' };
    return {
      status: 'fail',
      detail: dead
        .map((d) => `${d.file}: "${d.step}" guards on ${d.condition}, which no workflow/job env sets`)
        .join('; '),
    };
  });

  await check('env-parity', '.env.example vs .env.production.example', async () => {
    const base = envKeys(await fileText('.env.example'));
    const prod = envKeys(await fileText('.env.production.example'));
    if (!base || !prod) return { status: 'warn', detail: 'example env files are missing' };
    const missing = [...base].filter((key) => !prod.has(key)).sort();
    if (!missing.length) return { status: 'ok', detail: `${base.size} keys present in both` };
    return {
      status: 'warn',
      detail: `${missing.length} key(s) in .env.example are undocumented in production: ${missing.join(', ')}`,
      extra: { missing },
    };
  });

  await check('docs-commands', 'Documented npm scripts exist', async () => {
    const missing = await findMissingNpmScripts();
    if (!missing.length) return { status: 'ok', detail: 'every documented npm script is defined' };
    return {
      status: 'warn',
      detail: missing.map((m) => `npm run ${m.script} (${m.files.join(', ')})`).join('; '),
    };
  });

  await check('reports-ignored', 'Generated reports stay out of git', async () => {
    const ignore = (await fileText('.gitignore')) || '';
    const lines = ignore.split(/\r?\n/).map((line) => line.trim());
    if (lines.includes('reports/') || lines.includes('reports')) {
      return { status: 'ok', detail: 'reports/ is ignored' };
    }
    return { status: 'warn', detail: 'reports/ is not in .gitignore; monitoring artifacts can be committed' };
  });

  if (WITH_AUDIT) {
    await check('npm-audit', 'Production dependency audit', async () => {
      const { execFile } = await import('node:child_process');
      const output = await new Promise((resolve) => {
        execFile(
          'npm',
          ['audit', '--omit=dev', '--json'],
          { timeout: 120000, maxBuffer: 10 * 1024 * 1024 },
          (error, stdout) => resolve(stdout || ''),
        );
      });
      let parsed;
      try {
        parsed = JSON.parse(output);
      } catch {
        return { status: 'warn', detail: 'npm audit produced no parsable output' };
      }
      const vulns = parsed.metadata?.vulnerabilities || {};
      const severe = (vulns.high || 0) + (vulns.critical || 0);
      const detail = `${vulns.critical || 0} critical, ${vulns.high || 0} high, ${vulns.moderate || 0} moderate`;
      return { status: severe > 0 ? 'fail' : 'ok', detail };
    });
  }

  /* ---------- report ---------- */
  const counts = { fail: 0, warn: 0, ok: 0 };
  for (const result of results) counts[result.status] += 1;
  const status = counts.fail > 0 ? 'fail' : counts.warn > 0 ? 'warn' : 'ok';
  const summary = {
    generatedAt: startedAt.toISOString(),
    environment: ENV,
    targets: { storefront: STOREFRONT, api: API },
    status,
    counts,
    checks: results.map((r) => ({ ...r, ok: r.status === 'ok' })),
  };

  const stamp = summary.generatedAt.replace(/[:.]/g, '-');
  await mkdir(REPORT_DIR, { recursive: true });
  const jsonPath = path.join(REPORT_DIR, `heartbeat-${stamp}.json`);
  const mdPath = path.join(REPORT_DIR, `heartbeat-${stamp}.md`);
  await writeFile(jsonPath, JSON.stringify(summary, null, 2));
  await writeFile(mdPath, renderMarkdown(summary));

  if (DISCORD_ONLY) {
    process.stdout.write(`${JSON.stringify(discordPayload(summary))}\n`);
  } else if (JSON_ONLY) {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } else {
    console.log(renderConsole(summary));
    console.log(`\nReports: ${jsonPath}\n         ${mdPath}`);
  }
  process.exit(counts.fail > 0 ? 1 : 0);
}

function icon(status) {
  return status === 'fail' ? '🔴' : status === 'warn' ? '🟡' : '🟢';
}

function renderConsole(summary) {
  const lines = [
    `CREW DevOps heartbeat — ${summary.environment} — ${summary.generatedAt}`,
    `Overall: ${summary.status.toUpperCase()} (${summary.counts.fail} fail, ${summary.counts.warn} warn, ${summary.counts.ok} ok)`,
    '',
  ];
  for (const result of summary.checks) {
    lines.push(`${icon(result.status)} ${result.title}: ${result.detail}`);
  }
  return lines.join('\n');
}

function discordPayload(summary) {
  const colour = summary.status === 'fail' ? 15026253 : summary.status === 'warn' ? 15105570 : 3066993;
  const attention = summary.checks.filter((check) => check.status !== 'ok');
  let description = attention.length
    ? attention.map((check) => `${icon(check.status)} **${check.title}** — ${truncate(check.detail, 200)}`).join('\n')
    : 'All checks green: site, API, readiness, certificates, pipeline and repo hygiene.';
  if (description.length > 3500) description = `${description.slice(0, 3490)}…`;
  return {
    username: 'CREW DevOps',
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: `🩺 CREW daily heartbeat — ${summary.environment.toUpperCase()} — ${summary.status.toUpperCase()}`,
        description,
        color: colour,
        fields: [
          { name: 'Checks', value: `${summary.counts.ok} ok · ${summary.counts.warn} warn · ${summary.counts.fail} fail`, inline: true },
          { name: 'Storefront', value: summary.targets.storefront, inline: false },
        ],
        footer: { text: 'scripts/devops/heartbeat.mjs · full report in the Actions artifact' },
        timestamp: summary.generatedAt,
      },
    ],
  };
}

function truncate(value, max) {
  const text = String(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function renderMarkdown(summary) {
  const attention = summary.checks.filter((check) => check.status !== 'ok');
  const lines = [
    `# CREW DevOps heartbeat — ${summary.environment}`,
    '',
    `Generated ${summary.generatedAt}. Targets: ${summary.targets.storefront} / ${summary.targets.api}`,
    '',
    `**Overall:** ${summary.status.toUpperCase()} — ${summary.counts.fail} fail, ${summary.counts.warn} warn, ${summary.counts.ok} ok`,
    '',
  ];
  if (attention.length) {
    lines.push('## Needs attention', '');
    for (const check of attention) lines.push(`- ${icon(check.status)} **${check.title}** — ${check.detail}`);
    lines.push('');
  }
  lines.push('## All checks', '', '| | Check | Detail |', '| --- | --- | --- |');
  for (const check of summary.checks) {
    lines.push(`| ${icon(check.status)} | ${check.title} | ${String(check.detail).replace(/\|/g, '\\|')} |`);
  }
  lines.push('');
  return lines.join('\n');
}

main().catch((error) => {
  console.error('Heartbeat crashed:', error);
  process.exit(1);
});
