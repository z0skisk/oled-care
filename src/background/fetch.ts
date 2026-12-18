import type {FetchResourceRequest} from '../shared/types';

const FETCH_TIMEOUT_MS = 10_000;
const CHUNK_SIZE = 0x8000;

export function arrayBufferToDataUrl(buffer: ArrayBuffer, mimeType: string): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const chunk = bytes.subarray(i, i + CHUNK_SIZE);
    binary += String.fromCharCode(...chunk);
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

export async function handleFetchResource(req: FetchResourceRequest): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const sameOrigin = req.origin && req.url.startsWith(`${req.origin}/`);
    const response = await fetch(req.url, {
      cache: 'force-cache',
      credentials: sameOrigin ? 'same-origin' : 'omit',
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} fetching ${req.url}`);
    }
    if (req.responseType === 'data-url') {
      const contentType =
        req.mimeType ||
        response.headers.get('content-type')?.split(';')[0].trim() ||
        'application/octet-stream';
      const buffer = await response.arrayBuffer();
      return arrayBufferToDataUrl(buffer, contentType);
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}
