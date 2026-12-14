import { prisma } from '../config/prisma';

export interface HealthStatusResult {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  database: {
    status: 'connected' | 'disconnected';
    latencyMs?: number;
    error?: string;
  };
}

export async function checkHealth(): Promise<HealthStatusResult> {
  const startedAt = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return {
      status: 'ok',
      service: 'MelaAppBackend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database: {
        status: 'connected',
        latencyMs: Date.now() - startedAt,
      },
    };
  } catch (error) {
    return {
      status: 'degraded',
      service: 'MelaAppBackend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database: {
        status: 'disconnected',
        error: error instanceof Error ? error.message : 'Database check failed',
      },
    };
  }
}
