const cron = require('node-cron');
const Monitor = require('../models/Monitor');
const MonitorResult = require('../models/MonitorResult');
const { executeHttpRequest } = require('./httpRunner');

const INTERVAL_TO_CRON = {
  1: '*/1 * * * *',
  5: '*/5 * * * *',
  15: '*/15 * * * *',
};

// Active node-cron jobs keyed by string monitor ID
const activeTasks = new Map();

/**
 * Executes one monitor check against its saved request and stores the result in MongoDB.
 */
async function runMonitorCheck(monitorId) {
  try {
    const monitor = await Monitor.findById(monitorId).populate('requestId').lean();
    if (!monitor || !monitor.isActive || !monitor.requestId) {
      return null;
    }

    const reqDoc = monitor.requestId;
    const startedAt = Date.now();
    let statusCode = null;
    let responseTimeMs = 0;
    let isUp = false;
    let errorMessage = '';

    try {
      const response = await executeHttpRequest({
        method: reqDoc.method,
        url: reqDoc.url,
        queryParams: Array.isArray(reqDoc.queryParams) ? reqDoc.queryParams : [],
        headers: Array.isArray(reqDoc.headers) ? reqDoc.headers : [],
        bearerToken: reqDoc.bearerToken || '',
        body: reqDoc.body || '',
      });

      statusCode = response.status;
      responseTimeMs = response.timeMs;
      isUp = response.status >= 200 && response.status < 400;
      if (!isUp) {
        errorMessage = `HTTP ${response.status} ${response.statusText}`.trim();
      }
    } catch (err) {
      responseTimeMs = Date.now() - startedAt;
      isUp = false;
      errorMessage = err.message || 'Monitor request failed';
    }

    await MonitorResult.create({
      userId: monitor.userId,
      monitorId: monitor._id,
      statusCode,
      responseTimeMs,
      isUp,
      errorMessage,
    });

    return { statusCode, responseTimeMs, isUp, errorMessage };
  } catch (err) {
    console.error(`Monitor ${monitorId} check failed:`, err);
    return null;
  }
}

/**
 * Registers or replaces the node-cron job for an active monitor.
 */
function startMonitorJob(monitor) {
  const monitorId = String(monitor._id || monitor.id);
  stopMonitorJob(monitorId);

  const interval = monitor.intervalMinutes;
  const cronExpr = INTERVAL_TO_CRON[interval];
  if (!cronExpr || !monitor.isActive) return;

  const task = cron.schedule(cronExpr, async () => {
    try {
      await runMonitorCheck(monitorId);
    } catch (err) {
      console.error(`Scheduled monitor ${monitorId} error:`, err);
    }
  });

  activeTasks.set(monitorId, task);
}

/**
 * Stops and removes the node-cron job for a monitor.
 */
function stopMonitorJob(monitorId) {
  const idStr = String(monitorId);
  const existing = activeTasks.get(idStr);
  if (existing) {
    existing.stop();
    activeTasks.delete(idStr);
  }
}

/**
 * Starts cron jobs for all active monitors when the server boots.
 */
async function initMonitorScheduler() {
  try {
    const activeMonitors = await Monitor.find({ isActive: true }).lean();
    for (const monitor of activeMonitors) {
      startMonitorJob(monitor);
    }
    console.log(`Monitor scheduler initialized (${activeMonitors.length} active monitor(s)).`);
  } catch (err) {
    console.error('Failed to initialize monitor scheduler:', err);
  }
}

module.exports = {
  INTERVAL_TO_CRON,
  runMonitorCheck,
  startMonitorJob,
  stopMonitorJob,
  initMonitorScheduler,
};
