import dotenv from 'dotenv';
dotenv.config();

import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const TABLE_NAME_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

function getSupabaseEnv(): { url: string | null; anonKey: string | null } {
  const url = process.env.SUPABASE_URL?.trim() || null;
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim() || null;
  return { url, anonKey };
}

function getSafeUrlHost(rawUrl: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.hostname;
  } catch {
    return null;
  }
}

function createServerSupabaseClient(userAccessToken?: string): SupabaseClient | null {
  const { url, anonKey } = getSupabaseEnv();
  if (!url || !anonKey) return null;
  const headers: Record<string, string> = {};
  if (userAccessToken && userAccessToken.length > 0 && userAccessToken.length < 4096) {
    headers.Authorization = `Bearer ${userAccessToken}`;
  }
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers,
    },
  });
}

function extractBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  const token = header.slice('Bearer '.length).trim();
  if (!token || token.length > 4096) return undefined;
  return token;
}

const REFRESH_COOKIE_NAME = 'aquametrics_sb_rt';

function parseCookies(req: Request): Record<string, string> {
  const raw = req.headers.cookie;
  const map: Record<string, string> = {};
  if (!raw) return map;
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  });
  return map;
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim().toLowerCase();
  return req.secure || proto === 'https';
}

function setRefreshCookie(req: Request, res: Response, refreshToken: string): void {
  const maxAge = 60 * 60 * 24 * 14; // 14 days
  const encoded = encodeURIComponent(refreshToken);
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${REFRESH_COOKIE_NAME}=${encoded}; HttpOnly; Secure; SameSite=None; Partitioned; Path=/api/auth; Max-Age=${maxAge}`,
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${REFRESH_COOKIE_NAME}=${encoded}; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=${maxAge}`,
    );
  }
}

function clearRefreshCookie(req: Request, res: Response): void {
  if (isHttpsRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${REFRESH_COOKIE_NAME}=; HttpOnly; Secure; SameSite=None; Partitioned; Path=/api/auth; Max-Age=0`,
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${REFRESH_COOKIE_NAME}=; HttpOnly; SameSite=Lax; Path=/api/auth; Max-Age=0`,
    );
  }
}

function passesCsrfCheck(req: Request): boolean {
  const customHeader = String(req.headers['x-requested-with'] ?? '');
  if (customHeader === 'AquaMetrics') return true;
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '').split(',')[0].trim();
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

type SafeUserRole = 'admin' | 'manager' | 'researcher' | 'analyst' | 'viewer';

function normalizeRole(value: unknown): SafeUserRole | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  if (
    normalized === 'admin' ||
    normalized === 'manager' ||
    normalized === 'researcher' ||
    normalized === 'analyst' ||
    normalized === 'viewer'
  ) {
    return normalized;
  }
  return null;
}

interface ResolvedUserProfile {
  id: string;
  email: string;
  fullName: string;
  role: SafeUserRole;
  avatarUrl: string | null;
  roleSource: 'app_metadata' | 'user_roles_table' | 'profiles_table' | 'default';
  lastSignInAt: string | null;
  authMode: 'supabase';
}

/**
 * Resolves the authenticated user's profile strictly from their own verified Supabase session
 * keyed by auth.users.id (never just email, and never trusting mutable user_metadata.role).
 */
async function resolveAuthenticatedProfile(
  client: SupabaseClient,
  authUser: {
    id: string;
    email?: string | null;
    app_metadata?: Record<string, unknown>;
    user_metadata?: Record<string, unknown>;
    last_sign_in_at?: string | null;
  },
): Promise<ResolvedUserProfile> {
  const email = typeof authUser.email === 'string' ? authUser.email : '';
  const appMetaRole = normalizeRole(authUser.app_metadata?.role);

  // Check dedicated public.user_roles table linked by Supabase Auth user ID (user_id = authUser.id)
  let userRolesTableRole: SafeUserRole | null = null;
  try {
    const { data, error } = await client
      .from('user_roles')
      .select('role')
      .eq('user_id', authUser.id)
      .maybeSingle();
    if (!error && data) {
      userRolesTableRole = normalizeRole((data as { role?: unknown }).role);
    }
  } catch {
    // Table may not be migrated yet; fall through cleanly
  }

  // Optional non-destructive lookup from public.profiles scoped by the caller's own RLS token
  let dbProfile: { full_name?: unknown; avatar_url?: unknown } | null = null;
  try {
    const { data, error } = await client
      .from('profiles')
      .select('full_name, avatar_url')
      .eq('id', authUser.id)
      .maybeSingle();
    if (!error && data) {
      dbProfile = data as { full_name?: unknown; avatar_url?: unknown };
    }
  } catch {
    // Gracefully fall back to Auth metadata when profiles table is absent or restricted
  }

  const role: SafeUserRole = userRolesTableRole ?? appMetaRole ?? 'viewer';
  const roleSource: 'app_metadata' | 'user_roles_table' | 'profiles_table' | 'default' =
    userRolesTableRole ? 'user_roles_table' : appMetaRole ? 'app_metadata' : 'default';

  const dbFullName =
    typeof dbProfile?.full_name === 'string' && dbProfile.full_name.trim()
      ? dbProfile.full_name.trim()
      : null;
  const metaFullName =
    typeof authUser.user_metadata?.full_name === 'string' && authUser.user_metadata.full_name.trim()
      ? authUser.user_metadata.full_name.trim()
      : typeof authUser.user_metadata?.name === 'string' && authUser.user_metadata.name.trim()
        ? authUser.user_metadata.name.trim()
        : null;

  const fullName = dbFullName ?? metaFullName ?? (email ? email.split('@')[0] : 'Authenticated User');
  const avatarUrl =
    sanitizeAvatarUrl(dbProfile?.avatar_url) ??
    sanitizeAvatarUrl(authUser.user_metadata?.avatar_url) ??
    sanitizeAvatarUrl(authUser.user_metadata?.picture);

  return {
    id: authUser.id,
    email,
    fullName,
    role,
    avatarUrl,
    roleSource,
    lastSignInAt: authUser.last_sign_in_at ?? null,
    authMode: 'supabase',
  };
}

interface DiscoveredColumn {
  name: string;
  type: string;
  format?: string;
  required: boolean;
  description?: string;
}

interface DiscoveredTable {
  name: string;
  columns: DiscoveredColumn[];
  rowCount: number | null;
  lastUpdatedColumn: string | null;
  accessible: boolean;
  error?: string;
}

let cachedAllowedTables = new Set<string>();
let schemaCacheTimestamp = 0;

async function inspectSupabaseSchema(userAccessToken?: string): Promise<{
  connected: boolean;
  message: string;
  tables: DiscoveredTable[];
  inspectedAt: string;
  errorCode?: string;
  missingVars?: string[];
}> {
  const inspectedAt = new Date().toISOString();
  const { url, anonKey } = getSupabaseEnv();

  const missingVars: string[] = [];
  if (!url) missingVars.push('SUPABASE_URL');
  if (!anonKey) missingVars.push('SUPABASE_ANON_KEY');

  if (missingVars.length > 0) {
    return {
      connected: false,
      message: `Server-side Supabase credentials are not configured (${missingVars.join(', ')}). Configure them in AI Studio Secrets to connect your existing AquaMetrics project.`,
      tables: [],
      inspectedAt,
      errorCode: 'MISSING_ENV',
      missingVars,
    };
  }

  let parsedBase: URL;
  try {
    parsedBase = new URL(url!);
    if (parsedBase.protocol !== 'https:' && parsedBase.protocol !== 'http:') {
      throw new Error('Invalid protocol');
    }
  } catch {
    return {
      connected: false,
      message: 'Configured SUPABASE_URL is not a valid HTTP(S) URL.',
      tables: [],
      inspectedAt,
      errorCode: 'INVALID_URL',
    };
  }

  try {
    const restUrl = new URL('/rest/v1/', parsedBase).toString();
    const requestHeaders: Record<string, string> = {
      apikey: anonKey!,
      Accept: 'application/openapi+json',
    };
    const isJwtKey = anonKey!.split('.').length === 3 && anonKey!.startsWith('eyJ');
    if (userAccessToken) {
      requestHeaders.Authorization = `Bearer ${userAccessToken}`;
    } else if (isJwtKey) {
      requestHeaders.Authorization = `Bearer ${anonKey!}`;
    }

    const response = await fetch(restUrl, {
      method: 'GET',
      headers: requestHeaders,
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      let detail = '';
      try {
        const errBody = await response.text();
        if (errBody && errBody.length < 400) {
          detail = ` Details: ${errBody}`;
        }
      } catch {
        // Ignore body parse errors
      }
      return {
        connected: false,
        message: `Supabase schema inspection returned HTTP ${response.status}. Verify your project URL, anon/publishable key, and PostgREST OpenAPI exposure.${detail}`,
        tables: [],
        inspectedAt,
        errorCode: `HTTP_${response.status}`,
      };
    }

    const spec = (await response.json()) as {
      definitions?: Record<
        string,
        {
          properties?: Record<string, { type?: string; format?: string; description?: string }>;
          required?: string[];
        }
      >;
    };

    const definitions = spec.definitions ?? {};
    const tableNames = Object.keys(definitions)
      .filter((name) => TABLE_NAME_REGEX.test(name))
      .sort();

    cachedAllowedTables = new Set(tableNames);
    schemaCacheTimestamp = Date.now();

    const client = createServerSupabaseClient(userAccessToken);
    const tables: DiscoveredTable[] = [];

    for (const tableName of tableNames) {
      const def = definitions[tableName];
      const requiredSet = new Set(def.required ?? []);
      const columns: DiscoveredColumn[] = Object.entries(def.properties ?? {}).map(
        ([colName, prop]) => ({
          name: colName,
          type: prop.type ?? 'unknown',
          format: prop.format,
          required: requiredSet.has(colName),
          description: prop.description,
        }),
      );

      const candidateTimeCols = ['updated_at', 'created_at', 'recorded_at', 'measurement_date', 'date', 'timestamp'];
      const lastUpdatedColumn =
        candidateTimeCols.find((col) => columns.some((c) => c.name === col)) ?? null;

      let rowCount: number | null = null;
      let accessible = true;
      let tableError: string | undefined;

      if (client) {
        try {
          const { count, error } = await client
            .from(tableName)
            .select('*', { count: 'exact', head: true });
          if (error) {
            accessible = false;
            tableError = error.message;
          } else {
            rowCount = typeof count === 'number' ? count : null;
          }
        } catch (err) {
          accessible = false;
          tableError = err instanceof Error ? err.message : 'Unable to read table metadata';
        }
      }

      tables.push({
        name: tableName,
        columns,
        rowCount,
        lastUpdatedColumn,
        accessible,
        error: tableError,
      });
    }

    return {
      connected: true,
      message:
        tables.length > 0
          ? `Connected to existing AquaMetrics Supabase project. Discovered ${tables.length} public table${tables.length === 1 ? '' : 's'}.`
          : 'Connected to Supabase, but no public tables were exposed to the current role/RLS context.',
      tables,
      inspectedAt,
    };
  } catch (err) {
    return {
      connected: false,
      message: err instanceof Error ? `Unable to reach Supabase: ${err.message}` : 'Unable to reach Supabase project.',
      tables: [],
      inspectedAt,
      errorCode: 'NETWORK_ERROR',
    };
  }
}

const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(6).max(200),
});

const writeRecordSchema = z.object({
  record: z.record(z.string(), z.unknown()),
});

const updateRecordSchema = z.object({
  matchColumn: z.string().regex(TABLE_NAME_REGEX),
  matchValue: z.union([z.string().min(1).max(255), z.number()]),
  updates: z.record(z.string(), z.unknown()),
});

const predictiveCheckSchema = z.object({
  pondId: z.string().max(120).optional(),
  horizonDays: z.number().int().min(1).max(365).optional(),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Minimal security headers compatible with iframe preview
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'aquametrics-api', timestamp: new Date().toISOString() });
  });

  // Never returns secret values; only boolean status and safe hostname preview
  app.get('/api/config/status', (_req: Request, res: Response) => {
    const { url, anonKey } = getSupabaseEnv();
    res.json({
      configured: Boolean(url && anonKey),
      hasUrl: Boolean(url),
      hasAnonKey: Boolean(anonKey),
      urlHostPreview: getSafeUrlHost(url),
      checkedAt: new Date().toISOString(),
    });
  });

  // Inspect existing Supabase schema (tables & columns) without altering anything
  app.get('/api/supabase/schema', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const report = await inspectSupabaseSchema(token);
    res.json(report);
  });

  // Read-only live Supabase connectivity test using @supabase/supabase-js
  app.get('/api/supabase/connectivity-test', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    const timestamp = new Date().toISOString();
    const { url, anonKey } = getSupabaseEnv();

    const keyFormat = !anonKey
      ? 'missing'
      : anonKey.startsWith('sb_publishable_')
        ? 'publishable_key'
        : anonKey.startsWith('sb_secret_')
          ? 'secret_key_warning'
          : anonKey.split('.').length === 3 && anonKey.startsWith('eyJ')
            ? 'legacy_jwt_anon_key'
            : 'unrecognized_format';

    const diagnostics = {
      hasUrl: Boolean(url),
      hasAnonKey: Boolean(anonKey),
      urlHost: getSafeUrlHost(url),
      keyFormat,
      keyLength: anonKey ? anonKey.length : 0,
      clientInitialized: false,
    };

    if (!url || !anonKey) {
      res.status(503).json({
        success: false,
        timestamp,
        durationMs: Date.now() - startedAt,
        diagnostics,
        readOnly: true,
        error: {
          type: 'MISSING_CREDENTIALS',
          message: `Missing environment variable(s): ${[!url && 'SUPABASE_URL', !anonKey && 'SUPABASE_ANON_KEY'].filter(Boolean).join(', ')}.`,
        },
      });
      return;
    }

    const token = extractBearerToken(req);
    let client: SupabaseClient | null = null;
    try {
      client = createServerSupabaseClient(token);
      diagnostics.clientInitialized = Boolean(client);
    } catch (err) {
      res.status(500).json({
        success: false,
        timestamp,
        durationMs: Date.now() - startedAt,
        diagnostics,
        readOnly: true,
        error: {
          type: 'CLIENT_INIT_FAILED',
          message: err instanceof Error ? err.message : 'Failed to initialize Supabase client.',
        },
      });
      return;
    }

    if (!client) {
      res.status(500).json({
        success: false,
        timestamp,
        durationMs: Date.now() - startedAt,
        diagnostics,
        readOnly: true,
        error: {
          type: 'CLIENT_INIT_FAILED',
          message: 'Supabase client returned null.',
        },
      });
      return;
    }

    // Step 1: Discover existing tables (read-only OpenAPI check)
    const schemaReport = await inspectSupabaseSchema(token);

    // Step 2: Select target table strictly from query param (if valid), discovered tables, or safe read-only fallback probe list
    const requestedTable =
      typeof req.query.table === 'string' && TABLE_NAME_REGEX.test(req.query.table.trim())
        ? req.query.table.trim()
        : null;

    const candidateTables = requestedTable
      ? [requestedTable]
      : schemaReport.tables.length > 0
        ? schemaReport.tables.map((t) => t.name)
        : [
            'ponds',
            'farms',
            'batches',
            'stocking',
            'feeding',
            'feed_logs',
            'water_quality',
            'mortality',
            'mortality_logs',
            'growth_samples',
            'harvests',
            'harvest_sales',
            'sales',
            'expenses',
          ];

    const attempts: Array<{
      table: string;
      ok: boolean;
      rowsRetrieved: number;
      totalCount: number | null;
      errorCode?: string;
      errorMessage?: string;
      errorDetails?: string;
      errorHint?: string;
    }> = [];

    for (const tableName of candidateTables) {
      try {
        const { data, count, error } = await client
          .from(tableName)
          .select('*', { count: 'exact' })
          .limit(5);

        if (error) {
          attempts.push({
            table: tableName,
            ok: false,
            rowsRetrieved: 0,
            totalCount: null,
            errorCode: error.code,
            errorMessage: error.message,
            errorDetails: error.details,
            errorHint: error.hint,
          });
          // Stop probing early on credential/auth errors since every table will return the same auth error
          if (
            error.code === 'PGRST301' ||
            /invalid api key|jwt|unauthorized|no api key/i.test(error.message)
          ) {
            break;
          }
          continue;
        }

        const rowsRetrieved = Array.isArray(data) ? data.length : 0;
        res.json({
          success: true,
          timestamp,
          durationMs: Date.now() - startedAt,
          readOnly: true,
          diagnostics,
          schemaInspection: {
            connected: schemaReport.connected,
            discoveredTables: schemaReport.tables.map((t) => t.name),
            message: schemaReport.message,
            errorCode: schemaReport.errorCode ?? null,
          },
          queryResult: {
            tableName,
            recordsRetrieved: rowsRetrieved,
            totalRowCount: typeof count === 'number' ? count : null,
            note:
              rowsRetrieved === 0
                ? 'Query succeeded with 0 rows returned (table may be empty or filtered by Row Level Security).'
                : `Read-only query succeeded. Retrieved ${rowsRetrieved} sample record(s) out of ${typeof count === 'number' ? count : 'unknown'} total visible row(s).`,
          },
          attempts,
        });
        return;
      } catch (err) {
        attempts.push({
          table: tableName,
          ok: false,
          rowsRetrieved: 0,
          totalCount: null,
          errorCode: 'EXCEPTION',
          errorMessage: err instanceof Error ? err.message : 'Unexpected query exception.',
        });
      }
    }

    res.status(schemaReport.errorCode === 'HTTP_401' ? 401 : 400).json({
      success: false,
      timestamp,
      durationMs: Date.now() - startedAt,
      readOnly: true,
      diagnostics,
      schemaInspection: {
        connected: schemaReport.connected,
        discoveredTables: schemaReport.tables.map((t) => t.name),
        message: schemaReport.message,
        errorCode: schemaReport.errorCode ?? null,
      },
      queryResult: null,
      attempts,
      error: {
        type: 'QUERY_FAILED',
        message:
          attempts[0]?.errorMessage ??
          schemaReport.message ??
          'No accessible table could be queried with the current credentials/RLS policies.',
      },
    });
  });

  // Paginated table read proxy enforcing discovered table allowlist and RLS via Bearer token
  app.get('/api/supabase/table/:tableName', async (req: Request, res: Response) => {
    const rawTable = String(req.params.tableName ?? '').trim();
    if (!TABLE_NAME_REGEX.test(rawTable)) {
      res.status(400).json({ error: 'Invalid table name format.' });
      return;
    }

    const token = extractBearerToken(req);
    const client = createServerSupabaseClient(token);
    if (!client) {
      res.status(503).json({
        error: 'Supabase is not configured on the server. Add SUPABASE_URL and SUPABASE_ANON_KEY in AI Studio Secrets.',
        code: 'MISSING_ENV',
      });
      return;
    }

    // Refresh allowlist if cache is empty or older than 5 minutes
    if (cachedAllowedTables.size === 0 || Date.now() - schemaCacheTimestamp > 5 * 60 * 1000) {
      await inspectSupabaseSchema(token);
    }

    if (cachedAllowedTables.size > 0 && !cachedAllowedTables.has(rawTable)) {
      res.status(404).json({ error: `Table "${rawTable}" was not found in the exposed Supabase schema.` });
      return;
    }

    const page = Math.max(1, Math.min(10000, Number(req.query.page) || 1));
    const pageSize = Math.max(1, Math.min(500, Number(req.query.pageSize) || 50));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const sortBy = typeof req.query.sortBy === 'string' && TABLE_NAME_REGEX.test(req.query.sortBy)
      ? req.query.sortBy
      : undefined;
    const ascending = req.query.sortDir === 'asc';

    try {
      let query = client.from(rawTable).select('*', { count: 'exact' }).range(from, to);
      if (sortBy) {
        query = query.order(sortBy, { ascending, nullsFirst: false });
      }
      const { data, count, error } = await query;
      if (error) {
        res.status(error.code === '42501' ? 403 : 400).json({
          error: error.message,
          code: error.code,
          hint: error.hint,
        });
        return;
      }

      res.json({
        table: rawTable,
        page,
        pageSize,
        totalCount: count ?? 0,
        rows: data ?? [],
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unexpected query failure.',
      });
    }
  });

  // Authenticated insert proxy respecting Supabase RLS
  app.post('/api/supabase/records/:tableName', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required to insert records into Supabase.' });
      return;
    }

    const rawTable = String(req.params.tableName ?? '').trim();
    if (!TABLE_NAME_REGEX.test(rawTable)) {
      res.status(400).json({ error: 'Invalid table name format.' });
      return;
    }

    const parsed = writeRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid record payload.', details: parsed.error.flatten() });
      return;
    }

    const client = createServerSupabaseClient(token);
    if (!client) {
      res.status(503).json({ error: 'Supabase is not configured on the server.' });
      return;
    }

    const { data: userCheck, error: authError } = await client.auth.getUser(token);
    if (authError || !userCheck.user) {
      res.status(401).json({ error: 'Invalid or expired Supabase session.' });
      return;
    }

    const callerProfile = await resolveAuthenticatedProfile(client, userCheck.user);
    if (callerProfile.role !== 'admin') {
      res.status(403).json({
        error: 'Administrator role required to insert records through this endpoint.',
      });
      return;
    }

    if (cachedAllowedTables.size === 0) {
      await inspectSupabaseSchema(token);
    }
    if (!cachedAllowedTables.has(rawTable)) {
      res.status(404).json({ error: `Table "${rawTable}" is not in the discovered schema.` });
      return;
    }

    const { data, error } = await client.from(rawTable).insert(parsed.data.record).select().single();
    if (error) {
      res.status(error.code === '42501' ? 403 : 400).json({
        error: error.message,
        code: error.code,
        hint: error.hint,
      });
      return;
    }

    res.status(201).json({ row: data });
  });

  // Authenticated update proxy respecting Supabase RLS
  app.patch('/api/supabase/records/:tableName', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required to update records in Supabase.' });
      return;
    }

    const rawTable = String(req.params.tableName ?? '').trim();
    if (!TABLE_NAME_REGEX.test(rawTable)) {
      res.status(400).json({ error: 'Invalid table name format.' });
      return;
    }

    const parsed = updateRecordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update payload.', details: parsed.error.flatten() });
      return;
    }

    const client = createServerSupabaseClient(token);
    if (!client) {
      res.status(503).json({ error: 'Supabase is not configured on the server.' });
      return;
    }

    const { data: userCheck, error: authError } = await client.auth.getUser(token);
    if (authError || !userCheck.user) {
      res.status(401).json({ error: 'Invalid or expired Supabase session.' });
      return;
    }

    const callerProfile = await resolveAuthenticatedProfile(client, userCheck.user);
    if (callerProfile.role !== 'admin') {
      res.status(403).json({
        error: 'Administrator role required to update records through this endpoint.',
      });
      return;
    }

    if (cachedAllowedTables.size === 0) {
      await inspectSupabaseSchema(token);
    }
    if (!cachedAllowedTables.has(rawTable)) {
      res.status(404).json({ error: `Table "${rawTable}" is not in the discovered schema.` });
      return;
    }

    const { matchColumn, matchValue, updates } = parsed.data;
    const { data, error } = await client
      .from(rawTable)
      .update(updates)
      .eq(matchColumn, matchValue)
      .select();

    if (error) {
      res.status(error.code === '42501' ? 403 : 400).json({
        error: error.message,
        code: error.code,
        hint: error.hint,
      });
      return;
    }

    res.json({ rows: data ?? [] });
  });

  function getSafeEmailRedirectUrl(req: Request): string | undefined {
    const envUrl = process.env.APP_URL?.trim();
    if (envUrl) {
      try {
        const parsed = new URL(envUrl);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          return parsed.origin;
        }
      } catch {
        // Ignore malformed APP_URL
      }
    }
    const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
      .split(',')[0]
      .trim();
    const origin = req.headers.origin;
    if (origin && host) {
      try {
        const parsedOrigin = new URL(origin);
        if (
          (parsedOrigin.protocol === 'https:' || parsedOrigin.protocol === 'http:') &&
          parsedOrigin.host === host
        ) {
          return parsedOrigin.origin;
        }
      } catch {
        // Ignore malformed Origin
      }
    }
    return undefined;
  }

  function formatSupabaseAuthError(err: { message?: string; code?: string; status?: number }): {
    status: number;
    message: string;
    code: string;
  } {
    const rawMsg = (err.message ?? '').trim();
    const code = err.code ?? 'AUTH_ERROR';
    const lower = rawMsg.toLowerCase();

    if (code === 'email_not_confirmed' || lower.includes('email not confirmed')) {
      return {
        status: 403,
        code: 'EMAIL_NOT_CONFIRMED',
        message: 'Your email address has not been confirmed yet. Please check your inbox and click the confirmation link before signing in.',
      };
    }
    if (code === 'user_already_exists' || lower.includes('already registered') || lower.includes('already exists')) {
      return {
        status: 409,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'An account with this email address already exists. Please sign in instead.',
      };
    }
    if (code === 'over_email_send_rate_limit' || lower.includes('rate limit')) {
      return {
        status: 429,
        code: 'RATE_LIMITED',
        message: 'Too many authentication emails were requested recently. Please wait a few minutes and try again.',
      };
    }
    if (code === 'invalid_credentials' || lower.includes('invalid login credentials')) {
      return {
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email address or password.',
      };
    }
    if (code === 'weak_password' || lower.includes('password should be at least')) {
      return {
        status: 400,
        code: 'WEAK_PASSWORD',
        message: rawMsg || 'Password does not meet security requirements (minimum 6 characters).',
      };
    }
    if (code === 'otp_expired' || lower.includes('expired') || lower.includes('invalid token')) {
      return {
        status: 400,
        code: 'INVALID_OR_EXPIRED_LINK',
        message: 'This confirmation link is invalid or has expired. Please sign in or request a new link.',
      };
    }
    return {
      status: typeof err.status === 'number' && err.status >= 400 && err.status < 600 ? err.status : 400,
      code,
      message: rawMsg || 'Authentication request failed. Please try again.',
    };
  }

  // Supabase Auth proxies (keeps project credentials exclusively server-side)
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please provide a valid email address and password (minimum 6 characters).' });
        return;
      }

      const client = createServerSupabaseClient();
      if (!client) {
        res.status(503).json({
          error: 'Supabase authentication is unavailable because SUPABASE_URL and SUPABASE_ANON_KEY are not available in this server runtime.',
          code: 'MISSING_ENV',
        });
        return;
      }

      const { data, error } = await client.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });

      if (error || !data.session || !data.user) {
        const mapped = formatSupabaseAuthError(error ?? { message: 'Invalid email or password.', status: 401 });
        res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
        return;
      }

      const scopedClient = createServerSupabaseClient(data.session.access_token) ?? client;
      const profile = await resolveAuthenticatedProfile(scopedClient, data.user);

      if (data.session.refresh_token) {
        setRefreshCookie(req, res, data.session.refresh_token);
      }

      res.json({
        accessToken: data.session.access_token,
        expiresAt: data.session.expires_at ?? null,
        user: profile,
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? `Unable to reach Supabase Auth: ${err.message}` : 'Unexpected authentication server error.',
        code: 'AUTH_SERVER_ERROR',
      });
    }
  });

  // Read-only Supabase Auth service health/settings check (creates no users or records)
  app.get('/api/auth/health', async (_req: Request, res: Response) => {
    const { url, anonKey } = getSupabaseEnv();
    if (!url || !anonKey) {
      res.status(503).json({
        reachable: false,
        error: 'SUPABASE_URL or SUPABASE_ANON_KEY is not configured.',
      });
      return;
    }
    try {
      const settingsUrl = new URL('/auth/v1/settings', url).toString();
      const response = await fetch(settingsUrl, {
        method: 'GET',
        headers: { apikey: anonKey },
        signal: AbortSignal.timeout(8000),
      });
      const text = await response.text();
      if (!response.ok) {
        res.status(response.status).json({
          reachable: false,
          httpStatus: response.status,
          error: text || `Auth settings returned HTTP ${response.status}`,
        });
        return;
      }
      const settings = JSON.parse(text) as {
        disable_signup?: boolean;
        mailer_autoconfirm?: boolean;
        external?: { email?: boolean };
      };
      res.json({
        reachable: true,
        httpStatus: response.status,
        emailAuthEnabled: settings.external?.email ?? null,
        signupEnabled: settings.disable_signup === undefined ? null : !settings.disable_signup,
        emailAutoConfirm: settings.mailer_autoconfirm ?? null,
        checkedAt: new Date().toISOString(),
      });
    } catch (err) {
      res.status(502).json({
        reachable: false,
        error: err instanceof Error ? err.message : 'Unable to reach Supabase Auth service.',
      });
    }
  });

  app.post('/api/auth/signup', async (req: Request, res: Response) => {
    try {
      const schema = z.object({
        fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
        email: z.string().trim().email('Please enter a valid email address.').max(254),
        password: z.string().min(6, 'Password must be at least 6 characters.').max(200),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0]?.message ?? 'Please provide valid registration details.';
        res.status(400).json({ error: firstIssue, code: 'VALIDATION_ERROR' });
        return;
      }

      const client = createServerSupabaseClient();
      if (!client) {
        res.status(503).json({
          error: 'Supabase authentication is unavailable because SUPABASE_URL and SUPABASE_ANON_KEY are not available in this server runtime.',
          code: 'MISSING_ENV',
        });
        return;
      }

      const emailRedirectTo = getSafeEmailRedirectUrl(req);
      const { data, error } = await client.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          ...(emailRedirectTo ? { emailRedirectTo } : {}),
          data: {
            full_name: parsed.data.fullName,
          },
        },
      });

      if (error) {
        const mapped = formatSupabaseAuthError(error);
        res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
        return;
      }

      if (!data.user) {
        res.status(500).json({ error: 'Supabase Auth did not return a user record.', code: 'MISSING_USER' });
        return;
      }

      // Supabase returns empty identities array when email already exists with confirmation enabled
      const existingDuplicate =
        Array.isArray(data.user.identities) && data.user.identities.length === 0;
      if (existingDuplicate) {
        res.status(409).json({
          error: 'An account with this email address already exists. Please sign in instead.',
          code: 'EMAIL_ALREADY_REGISTERED',
        });
        return;
      }

    const savedFullName =
      typeof data.user.user_metadata?.full_name === 'string'
        ? data.user.user_metadata.full_name.trim()
        : '';

    let profile: ResolvedUserProfile | null = null;
    let profilesTableStatus: 'not_attempted_no_session' | 'saved_and_verified' | 'table_missing' | 'permission_denied' | 'error' =
      'not_attempted_no_session';
    let profilesTableError: string | null = null;

    if (data.session) {
      const scopedClient = createServerSupabaseClient(data.session.access_token) ?? client;

      // Verify profile row created by trigger first; fall back to upsert only if absent
      try {
        const { data: existingProfile, error: selectErr } = await scopedClient
          .from('profiles')
          .select('id, full_name, email')
          .eq('id', data.user.id)
          .maybeSingle();

        if (!selectErr && existingProfile) {
          profilesTableStatus = 'saved_and_verified';
          const existingName =
            typeof (existingProfile as { full_name?: unknown }).full_name === 'string'
              ? (existingProfile as { full_name: string }).full_name.trim()
              : '';
          if (existingName !== parsed.data.fullName) {
            await scopedClient
              .from('profiles')
              .update({ full_name: parsed.data.fullName, updated_at: new Date().toISOString() })
              .eq('id', data.user.id);
          }
        } else if (selectErr && (selectErr.code === 'PGRST205' || selectErr.code === '42P01')) {
          profilesTableStatus = 'table_missing';
          profilesTableError = selectErr.message;
        } else if (selectErr && selectErr.code === '42501') {
          profilesTableStatus = 'permission_denied';
          profilesTableError = selectErr.message;
        } else {
          const { error: upsertErr } = await scopedClient
            .from('profiles')
            .upsert(
              { id: data.user.id, full_name: parsed.data.fullName, email: data.user.email ?? parsed.data.email },
              { onConflict: 'id' },
            );
          if (!upsertErr) {
            profilesTableStatus = 'saved_and_verified';
          } else if (upsertErr.code === 'PGRST205' || upsertErr.code === '42P01') {
            profilesTableStatus = 'table_missing';
            profilesTableError = upsertErr.message;
          } else if (upsertErr.code === '42501') {
            profilesTableStatus = 'permission_denied';
            profilesTableError = upsertErr.message;
          } else {
            profilesTableStatus = 'error';
            profilesTableError = upsertErr.message;
          }
        }
      } catch (err) {
        profilesTableStatus = 'error';
        profilesTableError = err instanceof Error ? err.message : 'Profiles verification failed.';
      }

      // Re-fetch authoritative session user from Supabase Auth
      const { data: verifiedData } = await scopedClient.auth.getUser(data.session.access_token);
      profile = await resolveAuthenticatedProfile(scopedClient, verifiedData.user ?? data.user);

      if (data.session.refresh_token) {
        setRefreshCookie(req, res, data.session.refresh_token);
      }
    }

    const emailConfirmed = Boolean(data.session);
    res.status(201).json({
      message: emailConfirmed
        ? `Account created for ${savedFullName || data.user.email}. You are now signed in.`
        : `Account created in Supabase Auth for ${savedFullName || data.user.email}. Check your email inbox to confirm ${data.user.email} before signing in.`,
      requiresEmailConfirmation: !emailConfirmed,
      accessToken: data.session?.access_token ?? null,
      user: profile,
      verification: {
        authUserId: data.user.id,
        authEmail: data.user.email ?? null,
        fullNameSavedInMetadata: savedFullName === parsed.data.fullName,
        metadataFullName: savedFullName || null,
        profilesTableStatus,
        profilesTableError,
      },
    });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? `Unable to complete registration with Supabase Auth: ${err.message}` : 'Unexpected registration server error.',
        code: 'SIGNUP_SERVER_ERROR',
      });
    }
  });

  // Handle email confirmation redirects securely on the server (token_hash or hash-fragment session tokens)
  app.post('/api/auth/confirm', async (req: Request, res: Response) => {
    try {
      const schema = z.object({
        tokenHash: z.string().min(6).max(512).optional(),
        type: z.enum(['signup', 'email', 'magiclink', 'recovery', 'email_change']).optional(),
        accessToken: z.string().min(10).max(4096).optional(),
        refreshToken: z.string().min(6).max(2048).optional(),
      });
      const parsed = schema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid email confirmation parameters.', code: 'INVALID_CONFIRM_PARAMS' });
        return;
      }

      const client = createServerSupabaseClient();
      if (!client) {
        res.status(503).json({
          error: 'Supabase authentication is unavailable in this server runtime.',
          code: 'MISSING_ENV',
        });
        return;
      }

      if (parsed.data.tokenHash) {
        const { data, error } = await client.auth.verifyOtp({
          token_hash: parsed.data.tokenHash,
          type: parsed.data.type ?? 'email',
        });
        if (error || !data.user) {
          const mapped = formatSupabaseAuthError(error ?? { message: 'Confirmation link is invalid or expired.', status: 400 });
          res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
          return;
        }
        if (data.session) {
          const scopedClient = createServerSupabaseClient(data.session.access_token) ?? client;
          const profile = await resolveAuthenticatedProfile(scopedClient, data.user);
          if (data.session.refresh_token) {
            setRefreshCookie(req, res, data.session.refresh_token);
          }
          res.json({
            accessToken: data.session.access_token,
            expiresAt: data.session.expires_at ?? null,
            user: profile,
            message: `Email confirmed for ${profile.email}. You are now signed in.`,
          });
          return;
        }
        res.json({
          accessToken: null,
          user: null,
          message: 'Your email address has been confirmed. You can now sign in with your password.',
        });
        return;
      }

      if (parsed.data.accessToken) {
        const scopedClient = createServerSupabaseClient(parsed.data.accessToken);
        if (!scopedClient) {
          res.status(503).json({ error: 'Supabase client unavailable.', code: 'MISSING_ENV' });
          return;
        }
        const { data, error } = await scopedClient.auth.getUser(parsed.data.accessToken);
        if (error || !data.user) {
          const mapped = formatSupabaseAuthError(error ?? { message: 'Confirmation session token is invalid or expired.', status: 401 });
          res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
          return;
        }
        const profile = await resolveAuthenticatedProfile(scopedClient, data.user);
        if (parsed.data.refreshToken) {
          setRefreshCookie(req, res, parsed.data.refreshToken);
        }
        res.json({
          accessToken: parsed.data.accessToken,
          user: profile,
          message: `Email confirmed for ${profile.email}. You are now signed in.`,
        });
        return;
      }

      res.status(400).json({ error: 'Missing email confirmation token.', code: 'MISSING_TOKEN' });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? `Unable to verify email confirmation: ${err.message}` : 'Unexpected confirmation error.',
        code: 'CONFIRM_SERVER_ERROR',
      });
    }
  });

  // Restore authenticated Supabase session across page reloads via HttpOnly refresh cookie
  app.post('/api/auth/refresh', async (req: Request, res: Response) => {
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ authenticated: false, user: null, error: 'Cross-origin request rejected.' });
      return;
    }

    const cookies = parseCookies(req);
    const refreshToken = cookies[REFRESH_COOKIE_NAME];
    if (!refreshToken) {
      res.json({ authenticated: false, accessToken: null, user: null });
      return;
    }

    const client = createServerSupabaseClient();
    if (!client) {
      res.json({ authenticated: false, accessToken: null, user: null });
      return;
    }

    const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken });
    if (error || !data.session || !data.user) {
      clearRefreshCookie(req, res);
      res.status(401).json({ authenticated: false, accessToken: null, user: null });
      return;
    }

    const scopedClient = createServerSupabaseClient(data.session.access_token) ?? client;
    const profile = await resolveAuthenticatedProfile(scopedClient, data.user);

    if (data.session.refresh_token) {
      setRefreshCookie(req, res, data.session.refresh_token);
    }

    res.json({
      authenticated: true,
      accessToken: data.session.access_token,
      expiresAt: data.session.expires_at ?? null,
      user: profile,
    });
  });

  app.get('/api/auth/session', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.json({ authenticated: false, user: null });
      return;
    }

    const client = createServerSupabaseClient(token);
    if (!client) {
      res.json({ authenticated: false, user: null });
      return;
    }

    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ authenticated: false, user: null });
      return;
    }

    const profile = await resolveAuthenticatedProfile(client, data.user);

    res.json({
      authenticated: true,
      user: profile,
    });
  });

  let cachedAuthSettings: {
    checkedAtMs: number;
    reachable: boolean;
    emailAuthEnabled: boolean | null;
    signupEnabled: boolean | null;
    emailAutoConfirm: boolean | null;
    error: string | null;
  } | null = null;

  // Consolidated authentication & Supabase runtime status endpoint (never exposes secrets)
  app.get('/api/auth/status', async (req: Request, res: Response) => {
    const checkedAt = new Date().toISOString();
    const { url, anonKey } = getSupabaseEnv();
    const configured = Boolean(url && anonKey);

    let supabaseAuthReachable = false;
    let emailAuthEnabled: boolean | null = null;
    let signupEnabled: boolean | null = null;
    let emailAutoConfirm: boolean | null = null;
    let authCheckError: string | null = null;

    if (configured && url && anonKey) {
      const cacheFresh =
        cachedAuthSettings !== null && Date.now() - cachedAuthSettings.checkedAtMs < 15000;
      if (cacheFresh && cachedAuthSettings) {
        supabaseAuthReachable = cachedAuthSettings.reachable;
        emailAuthEnabled = cachedAuthSettings.emailAuthEnabled;
        signupEnabled = cachedAuthSettings.signupEnabled;
        emailAutoConfirm = cachedAuthSettings.emailAutoConfirm;
        authCheckError = cachedAuthSettings.error;
      } else {
        try {
          const settingsUrl = new URL('/auth/v1/settings', url).toString();
          const response = await fetch(settingsUrl, {
            method: 'GET',
            headers: { apikey: anonKey },
            signal: AbortSignal.timeout(6000),
          });
          if (response.ok) {
            const settings = (await response.json()) as {
              disable_signup?: boolean;
              mailer_autoconfirm?: boolean;
              external?: { email?: boolean };
            };
            supabaseAuthReachable = true;
            emailAuthEnabled = settings.external?.email ?? null;
            signupEnabled =
              settings.disable_signup === undefined ? null : !settings.disable_signup;
            emailAutoConfirm = settings.mailer_autoconfirm ?? null;
          } else {
            authCheckError = `Supabase Auth returned HTTP ${response.status}.`;
          }
        } catch (err) {
          authCheckError =
            err instanceof Error ? err.message : 'Unable to reach Supabase Auth service.';
        }
        cachedAuthSettings = {
          checkedAtMs: Date.now(),
          reachable: supabaseAuthReachable,
          emailAuthEnabled,
          signupEnabled,
          emailAutoConfirm,
          error: authCheckError,
        };
      }
    }

    let authenticated = false;
    let user: ResolvedUserProfile | null = null;
    const token = extractBearerToken(req);
    if (configured && token) {
      try {
        const client = createServerSupabaseClient(token);
        if (client) {
          const { data, error } = await client.auth.getUser(token);
          if (!error && data.user) {
            authenticated = true;
            user = await resolveAuthenticatedProfile(client, data.user);
          }
        }
      } catch {
        authenticated = false;
        user = null;
      }
    }

    res.json({
      configured,
      hasUrl: Boolean(url),
      hasAnonKey: Boolean(anonKey),
      urlHostPreview: getSafeUrlHost(url),
      supabaseAuthReachable,
      emailAuthEnabled,
      signupEnabled,
      emailAutoConfirm,
      authCheckError,
      authenticated,
      user,
      checkedAt,
    });
  });

  // Server-enforced administrator authorization check
  app.get('/api/admin/status', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({ authorized: false, error: 'Authentication required.' });
      return;
    }

    const client = createServerSupabaseClient(token);
    if (!client) {
      res.status(503).json({ authorized: false, error: 'Supabase is not configured on the server.' });
      return;
    }

    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ authorized: false, error: 'Invalid or expired Supabase session.' });
      return;
    }

    const profile = await resolveAuthenticatedProfile(client, data.user);
    if (profile.role !== 'admin') {
      res.status(403).json({
        authorized: false,
        error: 'Administrator role required.',
        user: profile,
      });
      return;
    }

    res.json({
      authorized: true,
      user: profile,
      checkedAt: new Date().toISOString(),
    });
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    if (!passesCsrfCheck(req)) {
      res.status(403).json({ error: 'Cross-origin request rejected.' });
      return;
    }
    const token = extractBearerToken(req);
    if (token) {
      const client = createServerSupabaseClient(token);
      if (client) {
        try {
          await client.auth.signOut();
        } catch {
          // Best-effort sign-out
        }
      }
    }
    clearRefreshCookie(req, res);
    res.json({ signedOut: true });
  });

  // Read-only predictive training readiness backed by live Supabase table counts (zero synthetic records)
  app.get('/api/predictive/readiness', async (req: Request, res: Response) => {
    const checkedAt = new Date().toISOString();
    const { url, anonKey } = getSupabaseEnv();
    const mlServiceConfigured = Boolean(process.env.PREDICTIVE_ML_API_URL?.trim());
    const token = extractBearerToken(req);

    // Exact existing tables confirmed in Supabase + expected supporting tables checked honestly
    const targetTables = [
      'ponds',
      'water_quality',
      'feeding_records',
      'mortality_records',
      'harvest_records',
      'sales_records',
      'expense_records',
      'growth_samples',
      'batches',
    ];

    if (!url || !anonKey) {
      const tables: Record<string, {
        table: string;
        exists: boolean | null;
        accessible: boolean;
        recordCount: number | null;
        columns: string[] | null;
        errorCode: string | null;
        errorMessage: string | null;
        checkedAt: string;
      }> = {};
      for (const table of targetTables) {
        tables[table] = {
          table,
          exists: null,
          accessible: false,
          recordCount: null,
          columns: null,
          errorCode: 'MISSING_ENV',
          errorMessage: 'SUPABASE_URL or SUPABASE_ANON_KEY is not configured on the server.',
          checkedAt,
        };
      }
      res.status(503).json({
        source: 'supabase',
        supabaseConfigured: false,
        authenticated: false,
        mlServiceConfigured,
        checkedAt,
        tables,
        missingTables: [],
        accessDeniedTables: [],
      });
      return;
    }

    let authenticated = false;
    let client = createServerSupabaseClient(token);
    if (token && client) {
      const { data: userRes, error: userErr } = await client.auth.getUser(token);
      if (!userErr && userRes.user) {
        authenticated = true;
      } else {
        // Avoid passing an expired/invalid JWT downstream
        client = createServerSupabaseClient();
      }
    }

    if (!client) {
      res.status(500).json({ error: 'Unable to initialize Supabase client.' });
      return;
    }

    const results = await Promise.all(
      targetTables.map(async (table) => {
        const tableCheckedAt = new Date().toISOString();
        try {
          // Use GET (not HEAD) so PostgREST returns exact error codes/messages (42501 vs PGRST205)
          const { data, count, error } = await client
            .from(table)
            .select('*', { count: 'exact' })
            .limit(1);

          if (error) {
            const isMissing = error.code === 'PGRST205' || error.code === '42P01';
            const isDenied = error.code === '42501' || error.code === 'PGRST301';
            return {
              table,
              exists: isMissing ? false : isDenied ? true : null,
              accessible: false,
              recordCount: null,
              columns: null,
              errorCode: error.code || 'QUERY_ERROR',
              errorMessage: error.message || 'Database query returned an error without details.',
              checkedAt: tableCheckedAt,
            };
          }

          const exactCount = typeof count === 'number' ? count : 0;
          // Expose column names only (never row values) when authenticated and sample row is returned
          const columns =
            authenticated && Array.isArray(data) && data.length > 0 && data[0] && typeof data[0] === 'object'
              ? Object.keys(data[0] as Record<string, unknown>)
              : null;

          return {
            table,
            exists: true,
            accessible: true,
            recordCount: exactCount,
            columns,
            errorCode: null,
            errorMessage: null,
            checkedAt: tableCheckedAt,
          };
        } catch (err) {
          return {
            table,
            exists: null,
            accessible: false,
            recordCount: null,
            columns: null,
            errorCode: 'EXCEPTION',
            errorMessage: err instanceof Error ? err.message : 'Unexpected error querying table.',
            checkedAt: tableCheckedAt,
          };
        }
      }),
    );

    const tables: Record<string, (typeof results)[number]> = {};
    const missingTables: string[] = [];
    const accessDeniedTables: string[] = [];
    for (const r of results) {
      tables[r.table] = r;
      if (r.exists === false) missingTables.push(r.table);
      if (r.errorCode === '42501' || r.errorCode === 'PGRST301') accessDeniedTables.push(r.table);
    }

    res.json({
      source: 'supabase',
      supabaseConfigured: true,
      authenticated,
      mlServiceConfigured,
      checkedAt,
      tables,
      missingTables,
      accessDeniedTables,
    });
  });

  // Predictive ML endpoint proxy — keeps existing API contracts & performs real server-side checks
  const ALLOWED_PREDICTIVE_MODELS = new Set([
    'feed-demand',
    'harvest-biomass',
    'mortality-risk',
    'production-trend',
    'water-quality-risk',
  ]);

  app.post('/api/predictive/:modelId', async (req: Request, res: Response) => {
    const startedAt = Date.now();
    const checkedAt = new Date().toISOString();
    const modelId = String(req.params.modelId ?? '').trim().toLowerCase();

    if (!ALLOWED_PREDICTIVE_MODELS.has(modelId)) {
      res.status(404).json({
        modelId,
        status: 'Model Not Connected',
        configured: false,
        validated: false,
        httpStatus: 404,
        latencyMs: Date.now() - startedAt,
        checkedAt,
        message: `Unknown predictive model endpoint "${modelId}".`,
        prediction: null,
        evaluation: null,
      });
      return;
    }

    const parsed = predictiveCheckSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        modelId,
        status: 'Model Not Connected',
        configured: false,
        validated: false,
        httpStatus: 400,
        latencyMs: Date.now() - startedAt,
        checkedAt,
        message: 'Invalid prediction request parameters.',
        prediction: null,
        evaluation: null,
      });
      return;
    }

    const rawBaseUrl = process.env.PREDICTIVE_ML_API_URL?.trim() || '';
    const mlApiKey = process.env.PREDICTIVE_ML_API_KEY?.trim() || '';

    if (!rawBaseUrl) {
      res.status(501).json({
        modelId,
        status: 'Model Not Connected',
        configured: false,
        validated: false,
        httpStatus: 501,
        latencyMs: Date.now() - startedAt,
        checkedAt,
        message:
          'PREDICTIVE_ML_API_URL is not configured on the server. No external machine-learning service is connected to this deployment.',
        prediction: null,
        evaluation: null,
      });
      return;
    }

    // Validate configured ML endpoint URL (HTTPS/HTTP only, block unsafe hosts)
    let targetUrl: URL;
    try {
      const base = new URL(rawBaseUrl);
      if (base.protocol !== 'https:' && base.protocol !== 'http:') {
        throw new Error('Only HTTP(S) URLs are allowed for PREDICTIVE_ML_API_URL.');
      }
      const host = base.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '169.254.169.254' ||
        host === '::1' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        throw new Error('Configured PREDICTIVE_ML_API_URL must point to an external reachable HTTPS endpoint, not a private or loopback address.');
      }
      targetUrl = new URL(`/api/predictive/${encodeURIComponent(modelId)}`, base.origin + base.pathname.replace(/\/+$/, '') + '/');
    } catch (err) {
      res.status(502).json({
        modelId,
        status: 'Model Not Connected',
        configured: true,
        validated: false,
        httpStatus: 502,
        latencyMs: Date.now() - startedAt,
        checkedAt,
        message: err instanceof Error ? err.message : 'Configured PREDICTIVE_ML_API_URL is invalid.',
        prediction: null,
        evaluation: null,
      });
      return;
    }

    // Perform real outbound server-side probe keeping API credentials exclusively on the server
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (mlApiKey) {
        headers.Authorization = `Bearer ${mlApiKey}`;
      }

      const upstream = await fetch(targetUrl.toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          modelId,
          pondId: parsed.data.pondId,
          horizonDays: parsed.data.horizonDays,
          mode: 'status_check',
        }),
        signal: AbortSignal.timeout(6000),
      });

      const latencyMs = Date.now() - startedAt;
      const bodyText = await upstream.text();
      let payload: Record<string, unknown> = {};
      try {
        payload = bodyText ? (JSON.parse(bodyText) as Record<string, unknown>) : {};
      } catch {
        payload = {};
      }

      if (!upstream.ok) {
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          modelId,
          status: 'Model Not Connected',
          configured: true,
          validated: false,
          httpStatus: upstream.status,
          latencyMs,
          checkedAt,
          message:
            typeof payload.message === 'string' && payload.message.trim()
              ? payload.message.trim()
              : typeof payload.error === 'string' && payload.error.trim()
                ? payload.error.trim()
                : `External ML service returned HTTP ${upstream.status}.`,
          prediction: null,
          evaluation: null,
        });
        return;
      }

      const validated = payload.validated === true;
      const evaluationRaw =
        payload.evaluation && typeof payload.evaluation === 'object'
          ? (payload.evaluation as Record<string, unknown>)
          : null;

      const evaluation =
        validated && evaluationRaw && evaluationRaw.evaluated === true
          ? {
              evaluated: true,
              evaluatedAt: typeof evaluationRaw.evaluatedAt === 'string' ? evaluationRaw.evaluatedAt : checkedAt,
              validationSplit:
                typeof evaluationRaw.validationSplit === 'string' ? evaluationRaw.validationSplit : null,
              sampleSize:
                typeof evaluationRaw.sampleSize === 'number' ? evaluationRaw.sampleSize : null,
              metrics:
                evaluationRaw.metrics && typeof evaluationRaw.metrics === 'object'
                  ? (evaluationRaw.metrics as Record<string, number | string | null>)
                  : {},
            }
          : null;

      res.json({
        modelId,
        status: validated ? 'Model Connected and Validated' : 'Model Not Connected',
        configured: true,
        validated,
        httpStatus: upstream.status,
        latencyMs,
        checkedAt,
        message:
          typeof payload.message === 'string' && payload.message.trim()
            ? payload.message.trim()
            : validated
              ? 'External ML endpoint responded and reported validated model status.'
              : 'Endpoint responded (HTTP 200) but did not return validated model metadata.',
        prediction: validated ? (payload.prediction ?? null) : null,
        evaluation,
      });
    } catch (err) {
      res.status(502).json({
        modelId,
        status: 'Model Not Connected',
        configured: true,
        validated: false,
        httpStatus: 502,
        latencyMs: Date.now() - startedAt,
        checkedAt,
        message:
          err instanceof Error
            ? `Failed to reach external ML endpoint: ${err.message}`
            : 'Failed to reach external ML endpoint.',
        prediction: null,
        evaluation: null,
      });
    }
  });

  // Ensure unknown /api/* routes always return JSON 404 (never Vite/SPA HTML)
  app.all('/api/*', (req: Request, res: Response) => {
    res.status(404).json({
      error: `API route not found: ${req.method} ${req.path}`,
      code: 'API_ROUTE_NOT_FOUND',
    });
  });

  // Ensure body-parser / unexpected API errors always return clean JSON (never HTML stack traces)
  app.use((err: unknown, req: Request, res: Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const maybeErr = err as { type?: string; status?: number; message?: string };
    if (req.path.startsWith('/api/')) {
      if (maybeErr?.type === 'entity.parse.failed') {
        res.status(400).json({ error: 'Invalid JSON request body.', code: 'INVALID_JSON' });
        return;
      }
      const status = typeof maybeErr?.status === 'number' && maybeErr.status >= 400 && maybeErr.status < 600
        ? maybeErr.status
        : 500;
      res.status(status).json({
        error: maybeErr?.message || 'Unexpected server error.',
        code: 'INTERNAL_SERVER_ERROR',
      });
      return;
    }
    next(err);
  });

  // Vite middleware in development, static dist serving in production
  const distPath = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const isProduction = process.env.NODE_ENV === 'production' && fs.existsSync(distIndex);
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AquaMetrics server listening on http://localhost:${PORT} (mode: ${isProduction ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AquaMetrics server:', err);
  process.exit(1);
});
