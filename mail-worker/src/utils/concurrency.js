// 等待已经启动的任务结束后再抛错，避免上层开始重试时仍有写入在进行。
export async function forEachLimit(items, limit, run) {
	let next = 0;
	let failure;
	async function worker() {
		while (!failure && next < items.length) {
			const item = items[next++];
			try {
				await run(item);
			} catch (error) {
				failure = error || new Error('Task failed');
			}
		}
	}
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
	if (failure) throw failure;
}
