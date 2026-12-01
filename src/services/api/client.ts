import { API_BASE_URL } from './config';

const ACTIVE_COMPANY_STORAGE_KEY = 'recruitai:active-company-id';

export function getActiveCompanyId(): string | null {
  return typeof window === 'undefined'
    ? null
    : window.localStorage.getItem(ACTIVE_COMPANY_STORAGE_KEY);
}

export function setActiveCompanyId(companyId: string | null): void {
  if (typeof window === 'undefined') return;
  if (companyId) window.localStorage.setItem(ACTIVE_COMPANY_STORAGE_KEY, companyId);
  else window.localStorage.removeItem(ACTIVE_COMPANY_STORAGE_KEY);
}

interface RequestConfig {
  timeoutMs?: number;
  notifyUnauthorized?: boolean;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

function getApiErrorDetail(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object' || !('detail' in payload)) return undefined;
  if (Array.isArray(payload.detail)) {
    return payload.detail
      .map((item: unknown) => {
        if (typeof item === 'object' && item !== null && 'msg' in item) {
          return String(item.msg);
        }
        return '';
      })
      .filter(Boolean)
      .join(' ');
  }
  return typeof payload.detail === 'string' ? payload.detail : undefined;
}

async function request(
  path: string,
  options: RequestInit,
  config: RequestConfig,
): Promise<Response> {
  const headers = new Headers(options.headers);
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const companyId = headers.get('X-Company-Id') ?? getActiveCompanyId();
  if (companyId) headers.set('X-Company-Id', companyId);

  const timeout = config.timeoutMs ? AbortSignal.timeout(config.timeoutMs) : undefined;
  const signal =
    options.signal && timeout
      ? AbortSignal.any([options.signal, timeout])
      : (options.signal ?? timeout);
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal,
      credentials: 'include',
      headers,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    if (timeout?.aborted) throw new ApiError('The request timed out. Try again.', 0);
    throw new ApiError("Can't reach the backend. Check that the API is running and try again.", 0);
  }

  if (response.ok) return response;

  const data: unknown = await response.json().catch(() => null);
  const detail = getApiErrorDetail(data);
  if (response.status === 401 && config.notifyUnauthorized !== false) {
    window.dispatchEvent(new Event('recruitai:unauthorized'));
  }
  if (response.status === 404 && detail === 'Company not found.') {
    window.dispatchEvent(new CustomEvent('recruitai:company-access-denied', { detail: companyId }));
  }
  if (
    response.status === 403 &&
    detail === "You do not have permission to view this company's data."
  ) {
    window.dispatchEvent(
      new CustomEvent('recruitai:company-view-access-denied', { detail: companyId }),
    );
  }
  throw new ApiError(detail || `Request failed (${response.status}). Try again.`, response.status);
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  config: RequestConfig = {},
): Promise<T> {
  const response = await request(path, options, config);
  if (response.status === 204) return null as T;
  try {
    return (await response.json()) as T;
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError('The API returned an unreadable response. Try again.', response.status);
  }
}

export async function downloadApiFile(path: string, filename: string): Promise<void> {
  const response = await request(path, {}, {});
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}
