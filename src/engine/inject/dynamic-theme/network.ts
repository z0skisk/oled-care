import {isContextValid} from '../../../shared/storage';
import {BG_MESSAGE} from '../../../shared/types';
import {shouldIgnoreCors} from '../../utils/network';

interface FetchRequest {
  url: string;
  responseType: 'data-url' | 'text';
  mimeType?: string;
  origin: string;
}

export async function bgFetch(request: FetchRequest): Promise<string> {
  const parsedURL = new URL(request.url);
  if (parsedURL.origin !== request.origin && shouldIgnoreCors(parsedURL)) {
    throw new Error('Cross-origin limit reached');
  }
  if (!isContextValid()) {
    throw new Error('Extension context invalidated');
  }
  const response = await chrome.runtime.sendMessage({
    type: BG_MESSAGE.FETCH_RESOURCE,
    data: request,
  });
  if (!response) {
    throw new Error(`Empty response fetching ${request.url}`);
  }
  if (response.error) {
    throw new Error(String(response.error));
  }
  return response.data as string;
}
