export interface ServiceRoute {
  path: string;
  target: string;
  requiresAuth: boolean;
  methods?: string[];
}

export interface CircuitBreakerState {
  failures: number;
  lastFailureTime: number;
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  successCount?: number; // Track successful probes in HALF_OPEN state
}

export interface ProxyOptions {
  target: string;
  changeOrigin?: boolean;
  pathRewrite?: Record<string, string>;
  timeout?: number;
}
