import { Worker } from 'worker_threads';
import os from 'os';
import { logger } from '../config/logger';

interface Task {
    id: string;
    input: Buffer;
    operations: any[];
    resolve: (value: any) =\u003e void;
reject: (error: any) =\u003e void;
}

export class WorkerPool {
    private workers: Worker[] = [];
    private queue: Task[] = [];
    private activeWorkers = 0;
    private workerScript: string;
    private poolSize: number;

    constructor(workerScript: string, size?: number) {
        this.workerScript = workerScript;
        this.poolSize = size || parseInt(process.env.MAX_WORKERS || String(os.cpus().length));
        this.initializeWorkers();
    }

    private initializeWorkers() {
        for (let i = 0; i \u003c this.poolSize; i++) {
            const worker = new Worker(this.workerScript);

            worker.on('message', (event) =\u003e {
                this.handleWorkerMessage(event);
            });

            worker.on('error', (error) =\u003e {
                logger.error({ error, workerId: i }, 'Worker error');
            });

            worker.on('exit', (code) =\u003e {
                if(code !== 0) {
                logger.error({ code, workerId: i }, 'Worker exited with error');
            }
        });

        this.workers.push(worker);
    }

        logger.info({ poolSize: this.poolSize }, 'Worker pool initialized');
}

    private handleWorkerMessage(event: any) {
    this.activeWorkers--;
    const { id, result, error } = event;

    // Find the task in queue by id
    const taskIndex = this.queue.findIndex((t) =\u003e t.id === id);
    if (taskIndex !== -1) {
        const task = this.queue.splice(taskIndex, 1)[0];

        if (error) {
            task.reject(new Error(error));
        } else {
            task.resolve(result);
        }
    }

    // Process next task in queue
    this.processNext();
}

    async process(taskData: { id: string; input: Buffer; operations: any[] }): Promise < any > {
    return new Promise((resolve, reject) =\u003e {
        const task: Task = {
            ...taskData,
            resolve,
            reject,
        };

        this.queue.push(task);
        this.processNext();
    });
}

    private processNext() {
    if (this.queue.length === 0) return;
    if (this.activeWorkers \u003e = this.workers.length) return;

    const task = this.queue[0]; // Keep in queue until completed
    const worker = this.workers[this.activeWorkers];

    this.activeWorkers++;

    worker.postMessage({
        id: task.id,
        input: task.input,
        operations: task.operations,
    });
}

    async terminate() {
    await Promise.all(this.workers.map((worker) =\u003e worker.terminate()));
    logger.info('Worker pool terminated');
}
}

// Singleton instance
let imageWorkerPool: WorkerPool;

export function getImageWorkerPool(): WorkerPool {
    if (!imageWorkerPool) {
        imageWorkerPool = new WorkerPool('./src/workers/image-processor.ts');
    }
    return imageWorkerPool;
}
