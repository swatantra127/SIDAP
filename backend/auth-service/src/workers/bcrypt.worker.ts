/**
 * Bcrypt Worker Thread
 * Handles CPU-intensive bcrypt operations in a separate thread
 */
import { parentPort } from 'worker_threads';
import bcrypt from 'bcryptjs';

interface WorkerMessage {
  id: string;
  type: 'hash' | 'compare';
  password: string;
  hash?: string;
  rounds?: number;
}

interface WorkerResponse {
  id: string;
  result?: string | boolean;
  error?: string;
}

if (!parentPort) {
  throw new Error('This file must be run as a worker thread');
}

parentPort.on('message', async (message: WorkerMessage) => {
  const response: WorkerResponse = { id: message.id };

  try {
    if (message.type === 'hash') {
      const rounds = message.rounds || 12;
      response.result = await bcrypt.hash(message.password, rounds);
    } else if (message.type === 'compare') {
      if (!message.hash) {
        throw new Error('Hash is required for compare operation');
      }
      response.result = await bcrypt.compare(message.password, message.hash);
    } else {
      throw new Error(`Unknown operation type: ${message.type}`);
    }
  } catch (error) {
    response.error = error instanceof Error ? error.message : String(error);
  }

  parentPort!.postMessage(response);
});
