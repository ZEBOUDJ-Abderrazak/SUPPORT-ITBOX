import { Request, Response, NextFunction } from 'express';

export interface RequestMetricSample {
  timestamp: number;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
}

export interface CircuitBreakerState {
  name: string;
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  consecutiveFailures: number;
  lastFailureAt: string | null;
  lastSuccessAt: string | null;
  openUntil: number | null;
}

const MAX_SAMPLES = 2000;
const WINDOW_MS = 5 * 60 * 1000; // 5-minute sliding window

const samples: RequestMetricSample[] = [];
let totalRequestsLifetime = 0;
let total5xxLifetime = 0;
let lastErrorAt: string | null = null;
let lastErrorSummary: string | null = null;

const circuitBreakers = new Map<string, CircuitBreakerState>();

export function recordRequestSample(sample: RequestMetricSample): void {
  totalRequestsLifetime += 1;
  if (sample.statusCode >= 500) {
    total5xxLifetime += 1;
    lastErrorAt = new Date(sample.timestamp).toISOString();
    lastErrorSummary = `${sample.method} ${sample.path} -> HTTP ${sample.statusCode}`;
  }
  samples.push(sample);
  if (samples.length > MAX_SAMPLES) {
    samples.shift();
  }
}

export function requestTelemetryMiddleware() {
  return (req: Request, res: Response, next: NextFunction) => {
    const startHr = process.hrtime.bigint();
    res.on('finish', () => {
      const elapsedMs = Number(process.hrtime.bigint() - startHr) / 1_000_000;
      const routePath = (req.originalUrl || req.url || '/').split('?')[0];
      if (!routePath.startsWith('/assets/') && !routePath.startsWith('/@')) {
        recordRequestSample({
          timestamp: Date.now(),
          method: req.method,
          path: routePath,
          statusCode: res.statusCode,
          durationMs: Math.round(elapsedMs * 100) / 100,
        });
      }
    });
    next();
  };
}

export function getTelemetrySummary() {
  const now = Date.now();
  const recent = samples.filter((s) => now - s.timestamp <= WINDOW_MS);
  const durations = recent.map((s) => s.durationMs).sort((a, b) => a - b);
  const count = recent.length;
  const err5xx = recent.filter((s) => s.statusCode >= 500).length;
  const err4xx = recent.filter((s) => s.statusCode >= 400 && s.statusCode < 500).length;
  const avgMs = count > 0 ? Math.round((durations.reduce((acc, v) => acc + v, 0) / count) * 100) / 100 : 0;
  const p95Index = count > 0 ? Math.min(count - 1, Math.floor(count * 0.95)) : 0;
  const p95Ms = count > 0 ? durations[p95Index] : 0;
  const errorRatePct = count > 0 ? Math.round((err5xx / count) * 1000) / 10 : 0;
  const rpm = Math.round((count / (WINDOW_MS / 60000)) * 10) / 10;

  return {
    windowSeconds: WINDOW_MS / 1000,
    recentRequests: count,
    totalRequestsLifetime,
    total5xxLifetime,
    recent5xx: err5xx,
    recent4xx: err4xx,
    errorRatePercent: errorRatePct,
    avgLatencyMs: avgMs,
    p95LatencyMs: p95Ms,
    requestsPerMinute: rpm,
    lastErrorAt,
    lastErrorSummary,
    circuitBreakers: Array.from(circuitBreakers.values()),
  };
}

export async function withTimeoutAndRetry<T>(
  name: string,
  fn: () => Promise<T>,
  options: { timeoutMs?: number; retries?: number; failureThreshold?: number; cooldownMs?: number } = {}
): Promise<{ ok: boolean; value?: T; latencyMs: number; attempts: number; error?: string; circuitState: string }> {
  const timeoutMs = options.timeoutMs ?? Number(process.env.HEALTH_CHECK_TIMEOUT_MS || 2500);
  const retries = options.retries ?? 1;
  const failureThreshold = options.failureThreshold ?? 3;
  const cooldownMs = options.cooldownMs ?? 30_000;

  let cb = circuitBreakers.get(name);
  if (!cb) {
    cb = {
      name,
      state: 'CLOSED',
      consecutiveFailures: 0,
      lastFailureAt: null,
      lastSuccessAt: null,
      openUntil: null,
    };
    circuitBreakers.set(name, cb);
  }

  const now = Date.now();
  if (cb.state === 'OPEN' && cb.openUntil && now < cb.openUntil) {
    return {
      ok: false,
      latencyMs: 0,
      attempts: 0,
      error: `Circuit breaker OPEN for ${name} until ${new Date(cb.openUntil).toISOString()}`,
      circuitState: cb.state,
    };
  }
  if (cb.state === 'OPEN' && (!cb.openUntil || now >= cb.openUntil)) {
    cb.state = 'HALF_OPEN';
  }

  let attempts = 0;
  let lastError = 'Unknown error';
  const startTotal = Date.now();

  for (let i = 0; i <= retries; i++) {
    attempts += 1;
    try {
      const value = await Promise.race<T>([
        fn(),
        new Promise<T>((_, reject) =>
          setTimeout(() => reject(new Error(`${name} probe timed out after ${timeoutMs}ms`)), timeoutMs)
        ),
      ]);
      cb.state = 'CLOSED';
      cb.consecutiveFailures = 0;
      cb.openUntil = null;
      cb.lastSuccessAt = new Date().toISOString();
      return {
        ok: true,
        value,
        latencyMs: Date.now() - startTotal,
        attempts,
        circuitState: cb.state,
      };
    } catch (err: any) {
      lastError = err?.message || String(err);
    }
  }

  cb.consecutiveFailures += 1;
  cb.lastFailureAt = new Date().toISOString();
  if (cb.consecutiveFailures >= failureThreshold) {
    cb.state = 'OPEN';
    cb.openUntil = Date.now() + cooldownMs;
  }

  return {
    ok: false,
    latencyMs: Date.now() - startTotal,
    attempts,
    error: lastError,
    circuitState: cb.state,
  };
}

export function resetTelemetryForTests(): void {
  samples.length = 0;
  totalRequestsLifetime = 0;
  total5xxLifetime = 0;
  lastErrorAt = null;
  lastErrorSummary = null;
  circuitBreakers.clear();
}
