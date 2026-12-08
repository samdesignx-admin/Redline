// Pure state transitions for a future server-side audit worker.
// No browser dependency or database side effects.
export const terminal = status => ["completed", "failed", "cancelled"].includes(status);
export function claimable(job, now = Date.now()) {
  return job.status === "queued" || (job.status === "running" && Date.parse(job.lease_until) <= now);
}
export function nextCheckpoint(job, {stage, result, total}) {
  if (job.status !== "running") throw new Error("Job is not running");
  if (!Number.isInteger(stage) || stage !== job.stage) throw new Error("Stale checkpoint");
  if (!Number.isInteger(total) || total <= stage) throw new Error("Invalid stage count");
  return {stage: stage + 1, checkpoint: {...job.checkpoint, [stage]: result}, status: stage + 1 === total ? "finalizing" : "queued", lease_until: null};
}
export function publicJob(job) {
  return {id:job.id,status:job.status,stage:job.stage,total:job.total,report_id:job.report_id ?? null};
}
