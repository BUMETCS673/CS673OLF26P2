import { useCallback, useEffect, useRef, useState } from 'react';

import { toFailure, type Failure } from '../api/client';
import { followJob } from '../api/jobs';
import type { MaterialsApi } from '../api/materials';
import type { Material } from '../api/types';

export const POLL_MS = 2000;
export const MAX_POLL_FAILURES = 3; // a dropped connection shouldn't end a long job's progress

const PROCESSING = 'processing';

const STAGE_MESSAGES: Partial<Record<string, string>> = {
  reading: 'Reading your file…',
  screening: 'Checking your file…',
  finding_topics: 'Finding topics…',
  // no count here: this goes in a status region, and a screen reader would read every update
  embedding: 'Saving your materials…',
};

// What to show while a file uploads or processes, or '' when it's neither
export function progressMessage(uploading: boolean, material: Material | null) {
  if (uploading) return 'Uploading your file…';
  if (material?.status !== PROCESSING) return '';
  return STAGE_MESSAGES[material.stage] ?? 'Waiting to start…';
}

/**
 * Uploads one file and follows it until it's ready or failed. Progress comes live from the file's
 * job, and polling takes over if the stream can't be used. `follow` can replace followJob in tests.
 * upload(file) starts over with a new file; reset() forgets it, and any answer still on its way.
 */
export function useMaterialUpload(api: MaterialsApi, follow: typeof followJob = followJob) {
  const [uploading, setUploading] = useState(false);
  const [material, setMaterial] = useState<Material | null>(null);
  const [error, setError] = useState<Failure | null>(null);
  // Each upload and reset gets a number, so a slow answer can't overwrite a later choice
  const latestUpload = useRef(0);

  const reset = useCallback(() => {
    latestUpload.current += 1;
    setUploading(false);
    setMaterial(null);
    setError(null);
  }, []);

  const upload = useCallback(
    async (file: File) => {
      const attempt = ++latestUpload.current;
      const isLatest = () => attempt === latestUpload.current;
      setUploading(true);
      setMaterial(null);
      setError(null);
      try {
        const uploaded = await api.upload(file);
        if (isLatest()) setMaterial(uploaded);
      } catch (failure) {
        if (isLatest()) setError(toFailure(failure));
      } finally {
        if (isLatest()) setUploading(false);
      }
    },
    [api],
  );

  // Only these ids restart the effect, so progress updates don't reset the timer or the stream
  const processingId = material?.status === PROCESSING ? material.id : null;
  const jobId = processingId === null ? null : material?.job_id;

  useEffect(() => {
    if (processingId === null) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    const stream = new AbortController();
    // A call, so TypeScript re-reads the flag after each await instead of keeping it narrowed
    const stopped = () => stream.signal.aborted;

    const poll = async () => {
      if (stopped()) return;
      try {
        const next = await api.getMaterial(processingId);
        if (stopped()) return;
        failures = 0;
        setMaterial(next);
      } catch (failure) {
        if (stopped()) return;
        failures += 1;
        if (failures >= MAX_POLL_FAILURES) {
          setError(toFailure(failure));
          return;
        }
      }
      timer = setTimeout(poll, POLL_MS);
    };

    if (jobId == null) {
      timer = setTimeout(poll, POLL_MS);
    } else {
      // The document has the final say either way, including on what a failed job left behind
      follow<Partial<Material>>(jobId, {
        signal: stream.signal,
        onProgress: ({ progress }) => {
          if (!stopped() && progress) setMaterial((current) => current && { ...current, ...progress });
        },
      }).then(poll, poll);
    }
    return () => {
      clearTimeout(timer);
      stream.abort();
    };
  }, [api, follow, processingId, jobId]);

  return { upload, reset, uploading, material, error };
}
