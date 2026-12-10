import express from 'express';
import { getDatabaseState } from '../config/db.js';
import { getLanAddresses } from '../utils/network.js';
import { listLogs, listRoomDevices, listRules } from '../store/stateStore.js';

export function createApiRouter(runtimeMeta) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'OmniBridge Core Server',
      database: getDatabaseState(),
      hostAgentConnected: runtimeMeta.getHostAgentStatus(),
      uptimeSeconds: Math.round(process.uptime())
    });
  });

  router.get('/network-info', (req, res) => {
    const lan = getLanAddresses();
    const clientPort = Number(process.env.CLIENT_DEV_PORT || 5173);
    const envPublic = (process.env.PUBLIC_CLIENT_URL || process.env.RENDER_EXTERNAL_URL || '').trim();
    const reqHost = req.get('x-forwarded-host') || req.get('host') || '';
    const isRemoteHost = reqHost && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(reqHost);
    const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
    const inferredPublic = isRemoteHost ? `${proto}://${reqHost}` : null;

    res.json({
      lanIp: lan.primary,
      interfaces: lan.all,
      suggestedClientUrl: `http://${lan.primary}:${clientPort}`,
      publicClientUrl: envPublic || inferredPublic
    });
  });

  router.get('/rooms/:code/state', async (req, res) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      const [devices, logs, rules] = await Promise.all([
        listRoomDevices(code),
        listLogs(code, 30),
        listRules(code)
      ]);
      res.json({ ok: true, code, devices, logs, rules });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  });

  return router;
}
