import config from '../config';
import logger from '../utils/logger';
import { CircuitBreakerState } from '../types';
import { circuitBreakerState, circuitBreakerFailures } from '../utils/metrics';

class CircuitBreaker {
  private states: Map<string, CircuitBreakerState> = new Map();
  private probesInFlight: Map<string, number> = new Map();

  constructor() {
    if (!config.circuitBreaker.enabled) {
      logger.info('Circuit breaker disabled');
    } else {
      logger.info('Circuit breaker enabled', {
        threshold: config.circuitBreaker.threshold,
        timeout: config.circuitBreaker.timeout,
        maxProbes: config.circuitBreaker.maxProbes,
        requiredSuccesses: config.circuitBreaker.requiredSuccesses,
      });
    }
  }

  /**
   * Get or initialize circuit breaker state for a service
   */
  private getState(serviceName: string): CircuitBreakerState {
    if (!this.states.has(serviceName)) {
      this.states.set(serviceName, {
        failures: 0,
        lastFailureTime: 0,
        state: 'CLOSED',
        successCount: 0,
      });
    }
    return this.states.get(serviceName)!;
  }

  /**
   * Check if request should be allowed
   */
  canRequest(serviceName: string): boolean {
    if (!config.circuitBreaker.enabled) {
      return true;
    }

    const state = this.getState(serviceName);

    if (state.state === 'CLOSED') {
      return true;
    }

    if (state.state === 'OPEN') {
      // Check if timeout has elapsed
      const now = Date.now();
      if (now - state.lastFailureTime >= config.circuitBreaker.timeout) {
        logger.info('Circuit breaker transitioning to HALF_OPEN', { service: serviceName });
        state.state = 'HALF_OPEN';
        state.successCount = 0; // Reset success counter
        this.probesInFlight.set(serviceName, 0); // Reset probe counter
        circuitBreakerState.set({ service: serviceName }, 2);
        // Don't return here - fall through to HALF_OPEN logic
      } else {
        return false;
      }
    }

    // HALF_OPEN state - allow up to maxProbes concurrent probe requests
    if (state.state === 'HALF_OPEN') {
      const currentProbes = this.probesInFlight.get(serviceName) || 0;
      
      if (currentProbes >= config.circuitBreaker.maxProbes) {
        // Already have max probes in flight, block this request
        return false;
      }
      
      // Allow the probe request
      this.probesInFlight.set(serviceName, currentProbes + 1);
      logger.debug('Allowing probe request', { 
        service: serviceName, 
        probesInFlight: currentProbes + 1,
        maxProbes: config.circuitBreaker.maxProbes,
      });
      return true;
    }

    return true;
  }

  /**
   * Record successful request
   */
  onSuccess(serviceName: string): void {
    if (!config.circuitBreaker.enabled) {
      return;
    }

    const state = this.getState(serviceName);

    if (state.state === 'HALF_OPEN') {
      // Decrement probe counter
      const currentProbes = this.probesInFlight.get(serviceName) || 0;
      this.probesInFlight.set(serviceName, Math.max(0, currentProbes - 1));
      
      // Increment success counter
      state.successCount = (state.successCount || 0) + 1;
      
      logger.info('Probe request succeeded', { 
        service: serviceName,
        successCount: state.successCount,
        requiredSuccesses: config.circuitBreaker.requiredSuccesses,
      });
      
      // Check if we have enough successful probes to close the circuit
      if (state.successCount >= config.circuitBreaker.requiredSuccesses) {
        logger.info('Circuit breaker closing after successful probes', { 
          service: serviceName,
          successCount: state.successCount,
        });
        state.state = 'CLOSED';
        state.failures = 0;
        state.successCount = 0;
        this.probesInFlight.set(serviceName, 0);
        circuitBreakerState.set({ service: serviceName }, 0);
      }
    } else if (state.state === 'CLOSED') {
      // Reset failure count on success
      state.failures = 0;
    }
  }

  /**
   * Record failed request
   */
  onFailure(serviceName: string): void {
    if (!config.circuitBreaker.enabled) {
      return;
    }

    const state = this.getState(serviceName);
    state.failures++;
    state.lastFailureTime = Date.now();

    circuitBreakerFailures.inc({ service: serviceName });

    if (state.state === 'HALF_OPEN') {
      // Decrement probe counter
      const currentProbes = this.probesInFlight.get(serviceName) || 0;
      this.probesInFlight.set(serviceName, Math.max(0, currentProbes - 1));
      
      logger.warn('Probe request failed - circuit breaker opening', { service: serviceName });
      state.state = 'OPEN';
      state.successCount = 0;
      this.probesInFlight.set(serviceName, 0);
      circuitBreakerState.set({ service: serviceName }, 1);
    } else if (state.failures >= config.circuitBreaker.threshold) {
      logger.warn('Circuit breaker opening due to failures', {
        service: serviceName,
        failures: state.failures,
        threshold: config.circuitBreaker.threshold,
      });
      state.state = 'OPEN';
      circuitBreakerState.set({ service: serviceName }, 1);
    }
  }

  /**
   * Get current state for monitoring
   */
  getStatus(): Record<string, CircuitBreakerState> {
    const status: Record<string, CircuitBreakerState> = {};
    this.states.forEach((state, service) => {
      status[service] = { ...state };
    });
    return status;
  }
}

export const circuitBreaker = new CircuitBreaker();
export default circuitBreaker;
