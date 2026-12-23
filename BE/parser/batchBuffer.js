// Batch Buffer — gom log thành lô trước khi ghi bulk vào OpenSearch
/**
 * Bộ đệm gom log theo lô. Promise của add() chỉ hoàn thành khi log đã được lưu,
 * nhờ đó BullMQ không đánh dấu job xong khi log mới nằm trong RAM.
 *
 * @param {Object} options
 * @param {number} options.size    - Số log tối đa trước khi flush
 * @param {number} options.flushMs - Thời gian chờ tối đa trước khi flush
 * @param {(batch: Object[]) => Promise<Object[]>} options.saveBatch - Lưu lô, trả về các log KHÔNG lưu được
 */
export function createBatchBuffer({ size, flushMs, saveBatch }) {
  let entries = [];
  let timer = null;

  async function flush() {
    clearTimeout(timer);
    timer = null;
    if (entries.length === 0) return;

    const batch = entries;
    entries = [];

    try {
      const unsaved = new Set(await saveBatch(batch.map((entry) => entry.log)));
      for (const { log, resolve, reject } of batch) {
        if (unsaved.has(log)) reject(new Error(`Không lưu được log ${log.hash_id}`));
        else resolve();
      }
    } catch (err) {
      for (const { reject } of batch) reject(err);
    }
  }

  function add(log) {
    return new Promise((resolve, reject) => {
      entries.push({ log, resolve, reject });
      if (entries.length >= size) flush();
      else if (!timer) timer = setTimeout(flush, flushMs);
    });
  }

  return { add, flush };
}
