import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import type { SqliteConnection } from '@sahl/db';
import crypto from 'node:crypto';

export const FEEDBACK_CATEGORIES = [
  'POS',
  'Inventory',
  'Invoicing',
  'Pricing',
  'Bug',
  'Suggestion',
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];
export type FeedbackLang = 'ar' | 'fr' | 'en';
export type FeedbackTable = 'preview_feedback' | 'quick_feedback';

export interface FeedbackInput {
  name?: unknown;
  contact?: unknown;
  businessType?: unknown;
  business_type?: unknown;
  category?: unknown;
  rating?: unknown;
  message?: unknown;
  lang?: unknown;
  pageContext?: unknown;
  page_context?: unknown;
  userAgent?: unknown;
  user_agent?: unknown;
}

export interface SanitizedFeedbackInput {
  name: string | null;
  contact: string | null;
  businessType: string | null;
  category: FeedbackCategory;
  rating: number;
  message: string;
  lang: FeedbackLang;
  pageContext: string;
  userAgent: string | null;
}

export interface FeedbackRecord {
  id: string;
  name: string | null;
  contact: string | null;
  businessType: string | null;
  category: FeedbackCategory;
  rating: number;
  message: string;
  lang: FeedbackLang;
  pageContext: string;
  createdAt: string;
}

export interface FeedbackSummary {
  totalCount: number;
  averageRating: number;
  byCategory: Record<string, number>;
}

export interface FeedbackListResult {
  storage: 'neon' | 'sqlite';
  summary: FeedbackSummary;
  items: FeedbackRecord[];
}

function getSqliteDdl(table: FeedbackTable): string {
  const safeTable = table === 'quick_feedback' ? 'quick_feedback' : 'preview_feedback';
  return `
CREATE TABLE IF NOT EXISTS ${safeTable} (
  id TEXT PRIMARY KEY,
  name TEXT,
  contact TEXT,
  business_type TEXT,
  category TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  message TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'ar',
  page_context TEXT,
  user_agent TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_${safeTable}_created_at
  ON ${safeTable} (created_at DESC);
`;
}

function sanitizeText(
  value: unknown,
  maxLength: number,
  allowNewlines = false,
): string | null {
  if (typeof value !== 'string') return null;
  const controlPattern = allowNewlines
    ? /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g
    : /[\u0000-\u001F\u007F]/g;
  const cleaned = value.replace(controlPattern, ' ').trim();
  if (!cleaned) return null;
  return cleaned.slice(0, maxLength);
}

export function validateAndSanitizeFeedback(
  raw: FeedbackInput | null | undefined,
  headerUserAgent?: string,
): { ok: true; data: SanitizedFeedbackInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  const rawCategory = sanitizeText(raw.category, 40);
  const matchedCategory = FEEDBACK_CATEGORIES.find(
    (c) => c.toLowerCase() === (rawCategory ?? '').toLowerCase(),
  );
  if (!matchedCategory) {
    return {
      ok: false,
      error: `Invalid category. Expected one of: ${FEEDBACK_CATEGORIES.join(', ')}.`,
    };
  }

  const parsedRating = Number(raw.rating);
  if (!Number.isFinite(parsedRating) || parsedRating < 1 || parsedRating > 5) {
    return { ok: false, error: 'Rating must be an integer between 1 and 5.' };
  }
  const rating = Math.round(parsedRating);

  const message = sanitizeText(raw.message, 2000, true);
  if (!message) {
    return { ok: false, error: 'Message is required.' };
  }

  const rawLang = sanitizeText(raw.lang, 10)?.toLowerCase() ?? 'ar';
  if (rawLang !== 'ar' && rawLang !== 'fr' && rawLang !== 'en') {
    return { ok: false, error: 'Invalid lang. Expected one of: ar, fr, en.' };
  }

  const name = sanitizeText(raw.name, 100);
  const contact = sanitizeText(raw.contact, 120);
  const businessType = sanitizeText(raw.businessType ?? raw.business_type, 100);
  const pageContext =
    sanitizeText(raw.pageContext ?? raw.page_context, 160) ?? 'preview';
  const userAgent =
    sanitizeText(raw.userAgent ?? raw.user_agent ?? headerUserAgent, 300);

  return {
    ok: true,
    data: {
      name,
      contact,
      businessType,
      category: matchedCategory,
      rating,
      message,
      lang: rawLang,
      pageContext,
      userAgent,
    },
  };
}

function mapRow(row: Record<string, unknown>): FeedbackRecord {
  const createdRaw = row.created_at;
  const createdAt =
    createdRaw instanceof Date
      ? createdRaw.toISOString()
      : typeof createdRaw === 'string'
        ? createdRaw
        : new Date().toISOString();

  return {
    id: String(row.id),
    name: row.name == null ? null : String(row.name),
    contact: row.contact == null ? null : String(row.contact),
    businessType: row.business_type == null ? null : String(row.business_type),
    category: String(row.category) as FeedbackCategory,
    rating: Number(row.rating),
    message: String(row.message),
    lang: (row.lang ? String(row.lang) : 'ar') as FeedbackLang,
    pageContext: row.page_context == null ? 'preview' : String(row.page_context),
    createdAt,
  };
}

export class FeedbackStore {
  private readonly sql: NeonQueryFunction<false, false> | null;
  private neonReadyPromises: Partial<Record<FeedbackTable, Promise<void>>> = {};
  private sqliteInitialized = new Set<FeedbackTable>();

  constructor(
    private readonly sqliteDb: SqliteConnection,
    databaseUrl = process.env.DATABASE_URL?.trim() || '',
    private readonly logger?: { warn: (obj: unknown, msg?: string) => void },
  ) {
    this.sql = databaseUrl ? neon(databaseUrl) : null;
  }

  hasNeonConfigured(): boolean {
    return this.sql !== null;
  }

  private ensureSqliteSchema(table: FeedbackTable): void {
    if (this.sqliteInitialized.has(table)) return;
    this.sqliteDb.exec(getSqliteDdl(table));
    this.sqliteInitialized.add(table);
  }

  private async ensureNeonSchema(table: FeedbackTable): Promise<void> {
    if (!this.sql) return;
    if (!this.neonReadyPromises[table]) {
      this.neonReadyPromises[table] = (async () => {
        if (table === 'quick_feedback') {
          await this.sql!`
            CREATE TABLE IF NOT EXISTS quick_feedback (
              id TEXT PRIMARY KEY,
              name TEXT,
              contact TEXT,
              business_type TEXT,
              category TEXT NOT NULL,
              rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
              message TEXT NOT NULL,
              lang TEXT NOT NULL DEFAULT 'ar',
              page_context TEXT,
              user_agent TEXT,
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
          `;
          await this.sql!`
            CREATE INDEX IF NOT EXISTS idx_quick_feedback_created_at
            ON quick_feedback (created_at DESC)
          `;
        } else {
          await this.sql!`
            CREATE TABLE IF NOT EXISTS preview_feedback (
              id TEXT PRIMARY KEY,
              name TEXT,
              contact TEXT,
              business_type TEXT,
              category TEXT NOT NULL,
              rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
              message TEXT NOT NULL,
              lang TEXT NOT NULL DEFAULT 'ar',
              page_context TEXT,
              user_agent TEXT,
              created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
          `;
          await this.sql!`
            CREATE INDEX IF NOT EXISTS idx_preview_feedback_created_at
            ON preview_feedback (created_at DESC)
          `;
        }
      })().catch((err) => {
        delete this.neonReadyPromises[table];
        throw err;
      });
    }
    await this.neonReadyPromises[table];
  }

  async createFeedback(
    input: SanitizedFeedbackInput,
    table: FeedbackTable = 'preview_feedback',
  ): Promise<{ storage: 'neon' | 'sqlite'; feedback: FeedbackRecord }> {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    if (this.sql) {
      try {
        await this.ensureNeonSchema(table);
        const rows = (
          table === 'quick_feedback'
            ? await this.sql`
                INSERT INTO quick_feedback (
                  id, name, contact, business_type, category, rating, message, lang, page_context, user_agent, created_at
                ) VALUES (
                  ${id},
                  ${input.name},
                  ${input.contact},
                  ${input.businessType},
                  ${input.category},
                  ${input.rating},
                  ${input.message},
                  ${input.lang},
                  ${input.pageContext},
                  ${input.userAgent},
                  ${createdAt}
                )
                RETURNING id, name, contact, business_type, category, rating, message, lang, page_context, created_at
              `
            : await this.sql`
                INSERT INTO preview_feedback (
                  id, name, contact, business_type, category, rating, message, lang, page_context, user_agent, created_at
                ) VALUES (
                  ${id},
                  ${input.name},
                  ${input.contact},
                  ${input.businessType},
                  ${input.category},
                  ${input.rating},
                  ${input.message},
                  ${input.lang},
                  ${input.pageContext},
                  ${input.userAgent},
                  ${createdAt}
                )
                RETURNING id, name, contact, business_type, category, rating, message, lang, page_context, created_at
              `
        ) as Record<string, unknown>[];

        if (rows[0]) {
          return { storage: 'neon', feedback: mapRow(rows[0]) };
        }
      } catch (err) {
        this.logger?.warn({ err, table }, 'Neon insert failed; falling back to SQLite');
      }
    }

    const safeTable = table === 'quick_feedback' ? 'quick_feedback' : 'preview_feedback';
    this.ensureSqliteSchema(safeTable);
    this.sqliteDb
      .prepare(
        `INSERT INTO ${safeTable} (
          id, name, contact, business_type, category, rating, message, lang, page_context, user_agent, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.name,
        input.contact,
        input.businessType,
        input.category,
        input.rating,
        input.message,
        input.lang,
        input.pageContext,
        input.userAgent,
        createdAt,
      );

    return {
      storage: 'sqlite',
      feedback: {
        id,
        name: input.name,
        contact: input.contact,
        businessType: input.businessType,
        category: input.category,
        rating: input.rating,
        message: input.message,
        lang: input.lang,
        pageContext: input.pageContext,
        createdAt,
      },
    };
  }

  async listFeedback(options?: {
    limit?: number;
    category?: FeedbackCategory;
    table?: FeedbackTable;
  }): Promise<FeedbackListResult> {
    const limit = Math.min(100, Math.max(1, Math.round(options?.limit ?? 20)));
    const categoryFilter = options?.category ?? null;
    const table: FeedbackTable = options?.table ?? 'preview_feedback';

    if (this.sql) {
      try {
        await this.ensureNeonSchema(table);
        const aggRows = (
          table === 'quick_feedback'
            ? await this.sql`
                SELECT
                  COUNT(*)::int AS total_count,
                  COALESCE(ROUND(AVG(rating)::numeric, 2), 0)::float AS avg_rating
                FROM quick_feedback
              `
            : await this.sql`
                SELECT
                  COUNT(*)::int AS total_count,
                  COALESCE(ROUND(AVG(rating)::numeric, 2), 0)::float AS avg_rating
                FROM preview_feedback
              `
        ) as Record<string, unknown>[];

        const catRows = (
          table === 'quick_feedback'
            ? await this.sql`
                SELECT category, COUNT(*)::int AS count
                FROM quick_feedback
                GROUP BY category
              `
            : await this.sql`
                SELECT category, COUNT(*)::int AS count
                FROM preview_feedback
                GROUP BY category
              `
        ) as Record<string, unknown>[];

        const itemRows = (
          table === 'quick_feedback'
            ? categoryFilter
              ? await this.sql`
                  SELECT id, name, contact, business_type, category, rating, message, lang, page_context, created_at
                  FROM quick_feedback
                  WHERE category = ${categoryFilter}
                  ORDER BY created_at DESC
                  LIMIT ${limit}
                `
              : await this.sql`
                  SELECT id, name, contact, business_type, category, rating, message, lang, page_context, created_at
                  FROM quick_feedback
                  ORDER BY created_at DESC
                  LIMIT ${limit}
                `
            : categoryFilter
              ? await this.sql`
                  SELECT id, name, contact, business_type, category, rating, message, lang, page_context, created_at
                  FROM preview_feedback
                  WHERE category = ${categoryFilter}
                  ORDER BY created_at DESC
                  LIMIT ${limit}
                `
              : await this.sql`
                  SELECT id, name, contact, business_type, category, rating, message, lang, page_context, created_at
                  FROM preview_feedback
                  ORDER BY created_at DESC
                  LIMIT ${limit}
                `
        ) as Record<string, unknown>[];

        const byCategory: Record<string, number> = {};
        for (const r of catRows) {
          byCategory[String(r.category)] = Number(r.count ?? 0);
        }

        return {
          storage: 'neon',
          summary: {
            totalCount: Number(aggRows[0]?.total_count ?? 0),
            averageRating: Number(aggRows[0]?.avg_rating ?? 0),
            byCategory,
          },
          items: itemRows.map(mapRow),
        };
      } catch (err) {
        this.logger?.warn({ err, table }, 'Neon query failed; falling back to SQLite');
      }
    }

    const safeTable = table === 'quick_feedback' ? 'quick_feedback' : 'preview_feedback';
    this.ensureSqliteSchema(safeTable);
    const agg = this.sqliteDb
      .prepare(
        `SELECT COUNT(*) AS total_count, COALESCE(ROUND(AVG(rating), 2), 0) AS avg_rating FROM ${safeTable}`,
      )
      .get<{ total_count: number; avg_rating: number }>();

    const catRows = this.sqliteDb
      .prepare(`SELECT category, COUNT(*) AS count FROM ${safeTable} GROUP BY category`)
      .all<{ category: string; count: number }>();

    const byCategory: Record<string, number> = {};
    for (const r of catRows) {
      byCategory[r.category] = Number(r.count);
    }

    const itemRows = categoryFilter
      ? this.sqliteDb
          .prepare(
            `SELECT id, name, contact, business_type, category, rating, message, lang, page_context, created_at
             FROM ${safeTable}
             WHERE category = ?
             ORDER BY created_at DESC
             LIMIT ?`,
          )
          .all<Record<string, unknown>>(categoryFilter, limit)
      : this.sqliteDb
          .prepare(
            `SELECT id, name, contact, business_type, category, rating, message, lang, page_context, created_at
             FROM ${safeTable}
             ORDER BY created_at DESC
             LIMIT ?`,
          )
          .all<Record<string, unknown>>(limit);

    return {
      storage: 'sqlite',
      summary: {
        totalCount: Number(agg?.total_count ?? 0),
        averageRating: Number(agg?.avg_rating ?? 0),
        byCategory,
      },
      items: itemRows.map(mapRow),
    };
  }
}
