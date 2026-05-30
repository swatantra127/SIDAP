/**
 * Bcrypt Worker Pool
 * Manages a pool of worker threads for CPU-intensive bcrypt operations
 * 
 * Benefits:
 * - Offloads bcrypt from main event loop
 * - Enables true parallelism on multi-core systems
 * - Prevents bcrypt from blocking other requests
 * - Scales with available CPU cores
 */
import { Worker } from 'worker_threads';
import path from 'path';
import os from 'os';
import logger from '../utils/logger';

interface WorkerTask {
  id: string;
  type: 'hash' | 'compare';
  password: string;
  hash?: string;
  rounds?: number;
  resolve: (result: string | boolean) => void;
  reject: (error: Error) => void;
}

interface WorkerWithQueue {
  worker: Worker;
  busy: boolean;
  tasksProcessed: number;
}

export class BcryptWorkerPool {
  private workers: WorkerWithQueue[] = [];
  private queue: WorkerTask[] = [];
  private taskCounter = 0;
  private poolSize: number;
  private workerPath: string;
  private enabled: boolean;

  constructor(poolSize?: number, enabled: boolean = true) {
    this.enabled = enabled;
    this.poolSize = poolSize || Math.max(2, os.cpus().length - 1); // Leave 1 core for main thread
    
    // Determine worker file path (handles both .ts in dev and .js in production)
    const isDev = process.env.NODE_ENV !== 'production';
    const workerFile = isDev ? 'bcrypt.worker.ts' : 'bcrypt.worker.js';
    this.workerPath = path.join(__dirname, workerFile);

    if (this.enabled) {
      this.initializePool();
    }

    logger.info(`Bcrypt worker pool initialized`, {
      enabled: this.enabled,
      poolSize: this.poolSize,
      cpuCores: os.cpus().length,
    });
  }

  private initializePool(): void {
    for (let i = 0; i < this.poolSize; i++) {
      this.addWorker();
    }
  }

  private addWorker(): void {
    const worker = new Worker(this.workerPath);
    const workerWithQueue: WorkerWithQueue = {
      worker,
      busy: false,
      tasksProcessed: 0,
    };

    worker.on('message', (response: { id: string; result?: any; error?: string }) => {
      workerWithQueue.busy = false;
      workerWithQueue.tasksProcessed++;

      // Find the task that corresponds to this response
      const taskIndex = this.queue.findIndex(t => t.id === response.id);
      if (taskIndex === -1) {
        logger.warn('Received response for unknown task', { taskId: response.id });
        this.processNextTask();
        return;
      }

      const task = this.queue.splice(taskIndex, 1)[0];

      if (response.error) {
        task.reject(new Error(response.error));
      } else {
        task.resolve(response.result);
      }

      this.processNextTask();
    });

    worker.on('error', (error) => {
      logger.error('Worker thread error', { error: error.message });
      workerWithQueue.busy = false;
      
      // Remove failed worker and add a new one
      const index = this.workers.indexOf(workerWithQueue);
      if (index > -1) {
        this.workers.splice(index, 1);
        this.addWorker();
      }
    });

    worker.on('exit', (code) => {
      if (code !== 0) {
        logger.warn('Worker stopped with exit code', { code });
      }
    });

    this.workers.push(workerWithQueue);
  }

  private processNextTask(): void {
    // Find a free worker
    const freeWorker = this.workers.find(w => !w.busy);
    if (!freeWorker) {
      return; // All workers busy
    }

    // Find a task that hasn't been sent yet (tasks in queue without a worker assigned)
    const task = this.queue.find(t => !this.isTaskProcessing(t.id));
    if (!task) {
      return; // No pending tasks
    }

    freeWorker.busy = true;
    freeWorker.worker.postMessage({
      id: task.id,
      type: task.type,
      password: task.password,
      hash: task.hash,
      rounds: task.rounds,
    });
  }

  private isTaskProcessing(taskId: string): boolean {
    return this.workers.some(w => w.busy);
  }

  /**
   * Hash a password using bcrypt in a worker thread
   */
  async hash(password: string, rounds: number = 12): Promise<string> {
    if (!this.enabled) {
      // Fallback to direct bcrypt if workers disabled
      const bcrypt = require('bcryptjs');
      return await bcrypt.hash(password, rounds);
    }

    return new Promise<string>((resolve, reject) => {
      const task: WorkerTask = {
        id: `hash-${++this.taskCounter}`,
        type: 'hash',
        password,
        rounds,
        resolve: resolve as (result: string | boolean) => void,
        reject,
      };

      this.queue.push(task);
      this.processNextTask();
    });
  }

  /**
   * Compare a password with a hash using bcrypt in a worker thread
   */
  async compare(password: string, hash: string): Promise<boolean> {
    if (!this.enabled) {
      // Fallback to direct bcrypt if workers disabled
      const bcrypt = require('bcryptjs');
      return await bcrypt.compare(password, hash);
    }

    return new Promise<boolean>((resolve, reject) => {
      const task: WorkerTask = {
        id: `compare-${++this.taskCounter}`,
        type: 'compare',
        password,
        hash,
        resolve: resolve as (result: string | boolean) => void,
        reject,
      };

      this.queue.push(task);
      this.processNextTask();
    });
  }

  /**
   * Get pool statistics
   */
  getStats() {
    return {
      poolSize: this.poolSize,
      queueLength: this.queue.length,
      busyWorkers: this.workers.filter(w => w.busy).length,
      totalTasksProcessed: this.workers.reduce((sum, w) => sum + w.tasksProcessed, 0),
    };
  }

  /**
   * Gracefully shutdown the worker pool
   */
  async shutdown(): Promise<void> {
    logger.info('Shutting down bcrypt worker pool');
    await Promise.all(this.workers.map(w => w.worker.terminate()));
    this.workers = [];
    this.queue = [];
  }
}

// Singleton instance
let workerPoolInstance: BcryptWorkerPool | null = null;

export function getBcryptWorkerPool(): BcryptWorkerPool {
  if (!workerPoolInstance) {
    const enabled = process.env.BCRYPT_WORKER_POOL_ENABLED !== 'false';
    const poolSize = parseInt(process.env.BCRYPT_WORKER_POOL_SIZE || '0', 10) || undefined;
    workerPoolInstance = new BcryptWorkerPool(poolSize, enabled);
  }
  return workerPoolInstance;
}

export async function shutdownBcryptWorkerPool(): Promise<void> {
  if (workerPoolInstance) {
    await workerPoolInstance.shutdown();
    workerPoolInstance = null;
  }
}
