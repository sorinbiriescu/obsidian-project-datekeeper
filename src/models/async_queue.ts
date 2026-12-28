export interface Batch {
    id: string;
    tasks: Array<() => Promise<void>>;
}

export class AsyncQueue {
    private queue: Array<Batch> = [];
    private isProcessing = false;
    private currentBatchPromise: Promise<boolean> | null = null;

    enqueue(task: () => Promise<void>): void {
        this.queue.push({ id: 'single-task-' + Date.now(), tasks: [task] });
        if (!this.isProcessing) {
            void this.process();
        }
    }

    async enqueueBatch(batch: Batch): Promise<boolean> {
        while (this.currentBatchPromise) {
            await this.currentBatchPromise;
        }

        const batchPromise = new Promise<boolean>((resolve, reject) => {
            void (async () => {
                try {
                    for (const task of batch.tasks) {
                        await task();
                    }
                    resolve(true);
                } catch (error) {
                    console.error(`Batch ${batch.id} failed:`, error);
                    reject(new Error(batch.id));
                } finally {
                    this.currentBatchPromise = null;
                }
            })();
        });
        this.currentBatchPromise = batchPromise;
        return await batchPromise;
    }

    private async process(): Promise<void> {
        if (this.isProcessing) return;
        this.isProcessing = true;
        try {
            while (this.queue.length > 0) {
                const batch = this.queue.shift()!;
                try {
                    await this.enqueueBatch(batch);
                } catch (failedBatchId) {
					console.error(`Batch ${String(failedBatchId)} failed and was not processed.`);
					this.queue = [];
                    break;
                }
            }
        } finally {
            this.isProcessing = false;
        }
    }
}
