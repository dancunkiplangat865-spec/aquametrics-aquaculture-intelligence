import type {
  AuthSessionUser,
  SupabaseConfigStatus,
  SupabaseSchemaReport,
} from '../types/aquametrics';

// Session token held strictly in memory (never localStorage or sessionStorage)
let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

function buildHeaders(includeJson = true): HeadersInit {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (inMemoryAccessToken) headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  return headers;
}

async function parseJsonSafe<T>(res: Response): Promise<T> {
  const text = await res.text();
  if (!text) return {} as T;
  const contentType = res.headers.get('content-type') ?? '';
  try {
    return JSON.parse(text) as T;
  } catch {
    const trimmed = text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    const preview = trimmed.length > 120 ? `${trimmed.slice(0, 120)}...` : trimmed;
    const isHtmlOrNotFound =
      contentType.includes('text/html') ||
      /the page could not be found|not found|<!doctype/i.test(trimmed);
    const hint = isHtmlOrNotFound
      ? `API endpoint (${res.url ? new URL(res.url, window.location.origin).pathname : 'API'}) returned HTTP ${res.status} with a non-JSON response. Confirm the full-stack AquaMetrics Express server is running at this URL (not a static-only host or stale deployment).`
      : `Server returned an unexpected non-JSON response (HTTP ${res.status}): ${preview || 'empty response'}`;
    throw new Error(hint);
  }
}

const PUBLIC_STATUS_TTL_MS = 60_000;
let cachedConfigStatus: { data: SupabaseConfigStatus; expiresAt: number } | null = null;
let inflightConfigStatus: Promise<SupabaseConfigStatus> | null = null;
let cachedPublicAuthStatus: { data: AuthStatusResponse; expiresAt: number } | null = null;
let inflightPublicAuthStatus: Promise<AuthStatusResponse> | null = null;

export async function fetchSupabaseConfigStatus(): Promise<SupabaseConfigStatus> {
  if (cachedConfigStatus && Date.now() < cachedConfigStatus.expiresAt) {
    return cachedConfigStatus.data;
  }
  if (inflightConfigStatus) return inflightConfigStatus;
  inflightConfigStatus = (async () => {
    const res = await fetch('/api/config/status', { headers: buildHeaders(false) });
    if (!res.ok) {
      throw new Error(`Unable to check server configuration (HTTP ${res.status}).`);
    }
    const data = await parseJsonSafe<SupabaseConfigStatus>(res);
    cachedConfigStatus = { data, expiresAt: Date.now() + PUBLIC_STATUS_TTL_MS };
    return data;
  })().finally(() => {
    inflightConfigStatus = null;
  });
  return inflightConfigStatus;
}

export interface AuthStatusResponse extends SupabaseConfigStatus {
  supabaseAuthReachable: boolean;
  emailAuthEnabled: boolean | null;
  signupEnabled: boolean | null;
  emailAutoConfirm: boolean | null;
  authCheckError: string | null;
  authenticated: boolean;
  user: AuthSessionUser | null;
}

export async function fetchAuthStatus(options?: { force?: boolean }): Promise<AuthStatusResponse> {
  const canUseCache = !inMemoryAccessToken && !options?.force;
  if (canUseCache && cachedPublicAuthStatus && Date.now() < cachedPublicAuthStatus.expiresAt) {
    return cachedPublicAuthStatus.data;
  }
  if (canUseCache && inflightPublicAuthStatus) return inflightPublicAuthStatus;

  const task = (async () => {
    const res = await fetch('/api/auth/status', {
      credentials: 'same-origin',
      headers: buildHeaders(false),
    });
    if (!res.ok) {
      throw new Error(`Unable to check authentication status (HTTP ${res.status}).`);
    }
    const data = await parseJsonSafe<AuthStatusResponse>(res);
    // Only cache anonymous, non-user config flags — never cache authenticated user profiles
    if (!inMemoryAccessToken && !data.authenticated) {
      cachedPublicAuthStatus = { data, expiresAt: Date.now() + PUBLIC_STATUS_TTL_MS };
    }
    return data;
  })();

  if (canUseCache) {
    inflightPublicAuthStatus = task.finally(() => {
      inflightPublicAuthStatus = null;
    });
    return inflightPublicAuthStatus;
  }
  return task;
}

export async function inspectSupabaseSchema(): Promise<SupabaseSchemaReport> {
  const res = await fetch('/api/supabase/schema', { headers: buildHeaders(false) });
  if (!res.ok) {
    const err = await parseJsonSafe<{ message?: string; error?: string }>(res);
    throw new Error(err.message ?? err.error ?? `Schema inspection failed (HTTP ${res.status}).`);
  }
  return parseJsonSafe<SupabaseSchemaReport>(res);
}

export interface TableQueryResult {
  table: string;
  page: number;
  pageSize: number;
  totalCount: number;
  rows: Record<string, unknown>[];
}

export async function fetchSupabaseTableRows(
  tableName: string,
  options: { page?: number; pageSize?: number; sortBy?: string; sortDir?: 'asc' | 'desc' } = {},
): Promise<TableQueryResult> {
  const params = new URLSearchParams();
  if (options.page) params.set('page', String(options.page));
  if (options.pageSize) params.set('pageSize', String(options.pageSize));
  if (options.sortBy) params.set('sortBy', options.sortBy);
  if (options.sortDir) params.set('sortDir', options.sortDir);

  const res = await fetch(`/api/supabase/table/${encodeURIComponent(tableName)}?${params.toString()}`, {
    headers: buildHeaders(false),
  });
  const payload = await parseJsonSafe<TableQueryResult & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(payload.error ?? `Failed to query table "${tableName}".`);
  }
  return payload;
}

export async function insertSupabaseRecord(
  tableName: string,
  record: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const res = await fetch(`/api/supabase/records/${encodeURIComponent(tableName)}`, {
    method: 'POST',
    headers: buildHeaders(true),
    body: JSON.stringify({ record }),
  });
  const payload = await parseJsonSafe<{ row?: Record<string, unknown>; error?: string }>(res);
  if (!res.ok) {
    throw new Error(payload.error ?? `Failed to insert record into "${tableName}".`);
  }
  return payload.row ?? {};
}

export async function updateSupabaseRecord(
  tableName: string,
  matchColumn: string,
  matchValue: string | number,
  updates: Record<string, unknown>,
): Promise<Record<string, unknown>[]> {
  const res = await fetch(`/api/supabase/records/${encodeURIComponent(tableName)}`, {
    method: 'PATCH',
    headers: buildHeaders(true),
    body: JSON.stringify({ matchColumn, matchValue, updates }),
  });
  const payload = await parseJsonSafe<{ rows?: Record<string, unknown>[]; error?: string }>(res);
  if (!res.ok) {
    throw new Error(payload.error ?? `Failed to update record in "${tableName}".`);
  }
  return payload.rows ?? [];
}

export interface AuthResponse {
  accessToken: string | null;
  user: AuthSessionUser | null;
  message?: string;
  requiresEmailConfirmation?: boolean;
  verification?: {
    authUserId: string;
    authEmail: string | null;
    fullNameSavedInMetadata: boolean;
    metadataFullName: string | null;
    profilesTableStatus:
      | 'not_attempted_no_session'
      | 'saved_and_verified'
      | 'table_missing'
      | 'permission_denied'
      | 'error';
    profilesTableError: string | null;
  };
}

const AUTH_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'AquaMetrics',
};

export async function loginWithSupabase(email: string, password: string): Promise<AuthResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: AUTH_HEADERS,
    body: JSON.stringify({ email, password }),
  });
  const payload = await parseJsonSafe<AuthResponse & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(payload.error ?? 'Sign-in failed.');
  }
  if (payload.accessToken) {
    setAccessToken(payload.accessToken);
  }
  return payload;
}

export async function signupWithSupabase(
  email: string,
  password: string,
  fullName: string,
): Promise<AuthResponse> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    credentials: 'same-origin',
    headers: AUTH_HEADERS,
    body: JSON.stringify({ email, password, fullName }),
  });
  const payload = await parseJsonSafe<AuthResponse & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(payload.error ?? 'Registration failed.');
  }
  if (payload.accessToken) {
    setAccessToken(payload.accessToken);
  }
  return payload;
}

export async function restoreSupabaseSession(): Promise<AuthResponse> {
  const res = await fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-Requested-With': 'AquaMetrics' },
  });
  if (!res.ok) {
    setAccessToken(null);
    return { accessToken: null, user: null };
  }
  const payload = await parseJsonSafe<{
    authenticated?: boolean;
    accessToken?: string | null;
    user?: AuthSessionUser | null;
  }>(res);
  if (payload.authenticated && payload.accessToken && payload.user) {
    setAccessToken(payload.accessToken);
    return { accessToken: payload.accessToken, user: payload.user };
  }
  setAccessToken(null);
  return { accessToken: null, user: null };
}

export async function fetchCurrentSupabaseProfile(): Promise<AuthSessionUser | null> {
  if (!inMemoryAccessToken) return null;
  const res = await fetch('/api/auth/session', {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  if (!res.ok) {
    if (res.status === 401) setAccessToken(null);
    return null;
  }
  const payload = await parseJsonSafe<{ authenticated?: boolean; user?: AuthSessionUser | null }>(res);
  return payload.authenticated && payload.user ? payload.user : null;
}

export async function confirmSupabaseAuthCallback(params: {
  tokenHash?: string;
  type?: string;
  accessToken?: string;
  refreshToken?: string;
}): Promise<AuthResponse> {
  const res = await fetch('/api/auth/confirm', {
    method: 'POST',
    credentials: 'same-origin',
    headers: AUTH_HEADERS,
    body: JSON.stringify(params),
  });
  const payload = await parseJsonSafe<AuthResponse & { error?: string }>(res);
  if (!res.ok) {
    throw new Error(payload.error ?? 'Email confirmation link could not be verified.');
  }
  if (payload.accessToken) {
    setAccessToken(payload.accessToken);
  }
  return payload;
}

export async function logoutFromSupabase(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        ...buildHeaders(false),
        'X-Requested-With': 'AquaMetrics',
      },
    });
  } finally {
    setAccessToken(null);
  }
}

export async function verifyAdminAccess(): Promise<{
  authorized: boolean;
  status: number;
  error?: string;
  user?: AuthSessionUser;
}> {
  const res = await fetch('/api/admin/status', {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  const payload = await parseJsonSafe<{
    authorized?: boolean;
    error?: string;
    user?: AuthSessionUser;
  }>(res);
  return {
    authorized: Boolean(res.ok && payload.authorized),
    status: res.status,
    error: payload.error,
    user: payload.user,
  };
}

export async function fetchPredictiveReadiness(): Promise<import('../types/aquametrics').PredictiveReadinessReport> {
  const res = await fetch('/api/predictive/readiness', {
    credentials: 'same-origin',
    headers: buildHeaders(false),
  });
  const payload = await parseJsonSafe<import('../types/aquametrics').PredictiveReadinessReport & { error?: string }>(res);
  if (!res.ok && !payload.tables) {
    throw new Error(payload.error ?? `Unable to fetch predictive readiness (HTTP ${res.status}).`);
  }
  return payload;
}

export async function checkPredictiveEndpoint(
  modelId: string,
  pondId?: string,
  horizonDays = 30,
): Promise<import('../types/aquametrics').PredictiveEndpointCheckResult> {
  const res = await fetch(`/api/predictive/${encodeURIComponent(modelId)}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: buildHeaders(true),
    body: JSON.stringify({ pondId: pondId || undefined, horizonDays }),
  });
  const payload = await parseJsonSafe<Partial<import('../types/aquametrics').PredictiveEndpointCheckResult>>(res);
  return {
    modelId: payload.modelId ?? modelId,
    status: payload.status ?? 'Model Not Connected',
    configured: Boolean(payload.configured),
    validated: Boolean(payload.validated),
    httpStatus: typeof payload.httpStatus === 'number' ? payload.httpStatus : res.status,
    latencyMs: typeof payload.latencyMs === 'number' ? payload.latencyMs : 0,
    checkedAt: payload.checkedAt ?? new Date().toISOString(),
    message: payload.message ?? `Server returned HTTP ${res.status}.`,
    prediction: payload.prediction ?? null,
    evaluation: payload.evaluation ?? null,
  };
}
