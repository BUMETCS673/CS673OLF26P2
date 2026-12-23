import { ApiError, sleep, toFailure } from './client';
import { pathId as id, type Request } from './request';
import type { JobEvent, JobStarted } from './types';

const FINISHED = new Set(['done', 'failed']);
const POLL_MS = 2000;
const POLL_ATTEMPTS = 450; // 15 minutes, so a stuck job can't keep a page polling forever

const unavailable = () => new ApiError(0, 'job_unavailable', "We couldn't follow this job. Please try again.");

interface FollowOptions<Progress> {
  onProgress?: (event: JobEvent<Progress>) => void;
  signal?: AbortSignal;
  EventSourceClass?: typeof EventSource | null; // null where the browser has none
}

// Follows a job's event stream and resolves with its finished event; onProgress hears the ones
// before it. The stream is closed once the job finishes, since a browser reconnects to a closed
// stream by itself. Aborting `signal` closes it and leaves the promise pending.
export function followJob<Progress = Record<string, unknown>>(
  jobId: number,
  { onProgress, signal, EventSourceClass = globalThis.EventSource }: FollowOptions<Progress> = {},
) {
  return new Promise<JobEvent<Progress>>((resolve, reject) => {
    // Without EventSource, callers fall back to polling, the same as for a blocked stream
    if (!EventSourceClass) {
      reject(unavailable());
      return;
    }
    const source = new EventSourceClass(`/api/jobs/${id(jobId)}/events`);
    signal?.addEventListener('abort', () => source.close());

    source.addEventListener('status', (message) => {
      const event = JSON.parse(message.data as string) as JobEvent<Progress>;
      if (FINISHED.has(event.status)) {
        source.close();
        resolve(event);
      } else {
        onProgress?.(event);
      }
    });

    // CONNECTING means it's reconnecting; CLOSED means it gave up, as on a 401 or 404
    source.onerror = () => {
      if (source.readyState === EventSourceClass.CLOSED) {
        source.close();
        reject(unavailable());
      }
    };
  });
}

// For when the stream can't be used, such as behind a proxy that blocks it. Going through
// `request` means a 401 signs the learner out, which a stream can't hear.
export async function pollJob(jobId: number, request: Request, wait = sleep): Promise<JobEvent> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const job = await request<JobEvent>(`/api/jobs/${id(jobId)}`);
    if (FINISHED.has(job.status)) return job;
    await wait(POLL_MS);
  }
  throw unavailable();
}

// Starts a job with a POST and waits for it, polling if the stream is unavailable. A failed job
// rejects with code job_failed and the field it names, if any.
export async function runJob(
  request: Request,
  path: string,
  body: unknown,
  follow: typeof followJob = followJob,
  poll: typeof pollJob = pollJob,
): Promise<JobEvent> {
  const { job_id: jobId } = await request<JobStarted>(path, { method: 'POST', body });
  const finished = await follow(jobId).catch((error: unknown) => {
    if (toFailure(error).code !== 'job_unavailable') throw error;
    return poll(jobId, request);
  });
  if (finished.status === 'failed') {
    const field = finished.result?.field;
    throw new ApiError(0, 'job_failed', finished.error ?? '', typeof field === 'string' ? field : undefined);
  }
  return finished;
}
