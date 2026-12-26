import { Worker } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis({
  host: process.env.REDIS_HOST ?? 'localhost',
  port: Number(process.env.REDIS_PORT ?? 6379),
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null,
});

const auditExportWorker = new Worker(
  'zamedu-system-jobs',
  async (job) => {
    console.log(`[ZAMEDU Worker] Processing job ${job.id} (${job.name})`, job.data);
    return { processedAt: new Date().toISOString() };
  },
  { connection },
);

auditExportWorker.on('completed', (job) => {
  console.log(`[ZAMEDU Worker] Completed job ${job.id}`);
});

auditExportWorker.on('failed', (job, err) => {
  console.error(`[ZAMEDU Worker] Failed job ${job?.id}:`, err.message);
});

console.log('[ZAMEDU Worker] Listening on queue zamedu-system-jobs');
