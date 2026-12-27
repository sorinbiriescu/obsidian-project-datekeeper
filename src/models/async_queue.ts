
export class AsyncQueue {
	private queue: Array<() => Promise<void>> = [];
	private isProcessing = false;

	enqueue(task: () => Promise<void>): void {
		this.queue.push(task);
		if (!this.isProcessing) {
			void this.process();
		}
	}

	private async process(): Promise<void> {
		this.isProcessing = true;
		try {
			while (this.queue.length > 0) {
				const task = this.queue.shift()!;
				try {
					await task();
				} catch (e) {
					console.error('Queue task failed', e);
				}
			}
		} finally {
			this.isProcessing = false;
		}
	}
}
