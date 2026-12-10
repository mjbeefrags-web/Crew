#!/usr/bin/env node
/**
 * Health Check Script for CREW Storefront
 * Checks uptime, response time, and basic HTTP health
 */

import { fetch } from 'undici';

const TARGET_URL = process.env.TARGET_URL || 'https://crewww-storefront.crewww-storefront.workers.dev/';
const ALERT_THRESHOLD_MS = Number(process.env.ALERT_THRESHOLD_MS || 5000);
const DISCORD_WEBHOOK = process.env.DISCORD_WEBHOOK;
const REPORTS_DIR = 'reports';

async function ensureDir(dir) {
  const fs = await import('fs/promises');
  await fs.mkdir(dir, { recursive: true });
}

async function writeReport(data) {
  await ensureDir(REPORTS_DIR);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `${REPORTS_DIR}/health-${timestamp}.json`;
  const fs = await import('fs/promises');
  await fs.writeFile(filename, JSON.stringify(data, null, 2));
  return filename;
}

async function sendDiscordAlert(message) {
  if (!DISCORD_WEBHOOK) return;
  try {
    await fetch(DISCORD_WEBHOOK, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: message }),
    });
  } catch (e) {
    console.error('Failed to send Discord alert:', e.message);
  }
}

async function checkHealth() {
  const start = Date.now();
  let response;
  let error = null;

  try {
    response = await fetch(TARGET_URL, {
      method: 'GET',
      headers: {
        'User-Agent': 'CREW-Monitor/1.0',
        'Accept': 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
    });
  } catch (e) {
    error = e.message;
  }

  const duration = Date.now() - start;
  const timestamp = new Date().toISOString();

  const result = {
    timestamp,
    url: TARGET_URL,
    status: error ? 'DOWN' : (response?.ok ? 'UP' : 'DEGRADED'),
    statusCode: response?.status,
    responseTimeMs: duration,
    thresholdMs: ALERT_THRESHOLD_MS,
    error,
    headers: response ? Object.fromEntries(response.headers.entries()) : null,
  };

  // Check thresholds
  const alerts = [];
  if (error) {
    alerts.push(`🔴 Site is DOWN: ${error}`);
  } else if (!response.ok) {
    alerts.push(`🟠 HTTP ${response.status}: ${response.statusText}`);
  } else if (duration > ALERT_THRESHOLD_MS) {
    alerts.push(`🟡 Slow response: ${duration}ms > ${ALERT_THRESHOLD_MS}ms`);
  }

  console.log(`Health Check: ${result.status} | ${duration}ms | ${response?.status || 'N/A'}`);

  if (alerts.length > 0) {
    const message = `**CREW Health Alert**\n${alerts.join('\n')}\nURL: ${TARGET_URL}\nTime: ${timestamp}`;
    await sendDiscordAlert(message);
    console.error('ALERTS:', alerts.join(', '));
  }

  const reportFile = await writeReport(result);
  console.log(`Report saved: ${reportFile}`);

  if (error || !response?.ok) {
    process.exit(1);
  }
}

checkHealth().catch(e => {
  console.error('Health check failed:', e);
  process.exit(1);
});