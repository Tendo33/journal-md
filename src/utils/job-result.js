/** 后台登记的导出任务（utils/export-jobs.js）→ describeResult / showPaywall 用的结果 */
export function jobResult(job) {
  if (job.state === 'done') return { ok: true, ...job.result };
  const { code, ...details } = job.error || {};
  delete details.message;
  return { ...details, ok: false, error: !code || code === 'failed' ? 'unknown' : code };
}
