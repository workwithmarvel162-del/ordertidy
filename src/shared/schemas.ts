import { z } from 'zod';

export const OrderStatusSchema = z.enum([
  'draft',
  'confirmed',
  'in_progress',
  'ready',
  'completed',
]);

export const FulfillmentTypeSchema = z.enum(['delivery', 'pickup', 'unknown']);

export const IssueTypeSchema = z.enum([
  'missing_detail',
  'conflict',
  'ambiguous_date',
  'uncertain_quantity',
  'other',
]);

export const IssueSeveritySchema = z.enum(['critical', 'warning']);

export const OrderIssueSchema = z.object({
  id: z.string().uuid(),
  type: IssueTypeSchema,
  severity: IssueSeveritySchema,
  field: z.string().min(1),
  description: z.string().min(1),
  source_excerpt: z.string().nullable(),
  resolved: z.boolean(),
  origin: z.enum(['ai', 'system']),
});

export const OrderItemSchema = z.object({
  id: z.string().uuid(),
  order_id: z.string().uuid(),
  description: z.string().trim().min(1, 'Item description is required'),
  quantity: z.number().positive().nullable(),
  unit: z.string().trim().nullable(),
  variant: z.string().trim().nullable(),
  notes: z.array(z.string().trim().min(1)),
  is_completed: z.boolean(),
  needs_recheck: z.boolean(),
});

export const OrderSchema = z.object({
  id: z.string().uuid(),
  customer_name: z.string().trim().nullable(),
  customer_contact: z.string().trim().nullable(),
  source_text: z.string().min(1),
  summary: z.string().trim().nullable(),
  fulfillment_type: FulfillmentTypeSchema,
  requested_date_text: z.string().trim().nullable(),
  requested_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  requested_time: z.string().trim().nullable(),
  confirmed_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  confirmed_time: z.string().trim().nullable(),
  delivery_address: z.string().trim().nullable(),
  special_instructions: z.array(z.string().trim().min(1)),
  status: OrderStatusSchema,
  issues: z.array(OrderIssueSchema),
  items: z.array(OrderItemSchema),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  confirmed_at: z.string().datetime().nullable(),
});

export type Order = z.infer<typeof OrderSchema>;
export type OrderItem = z.infer<typeof OrderItemSchema>;
export type OrderIssue = z.infer<typeof OrderIssueSchema>;
export type OrderStatus = z.infer<typeof OrderStatusSchema>;
export type FulfillmentType = z.infer<typeof FulfillmentTypeSchema>;
export type IssueType = z.infer<typeof IssueTypeSchema>;
export type IssueSeverity = z.infer<typeof IssueSeveritySchema>;

export const STORAGE_KEY = 'ordertidy_v1_store';
export const CURRENT_SCHEMA_VERSION = 1;

export const LocalStoreEnvelopeSchema = z.object({
  schema_version: z.number().int().positive(),
  orders: z.array(OrderSchema),
});

export const MAX_ORDER_TEXT_LENGTH = 4000;
export const MIN_ORDER_TEXT_LENGTH = 5;

export const ExtractRequestSchema = z.object({
  text: z
    .string()
    .transform((s) => s.trim())
    .pipe(
      z
        .string()
        .min(MIN_ORDER_TEXT_LENGTH, 'Please paste a longer order message (at least 5 characters).')
        .max(
          MAX_ORDER_TEXT_LENGTH,
          `Message exceeds the ${MAX_ORDER_TEXT_LENGTH.toLocaleString()} character limit.`
        )
    ),
  timezone: z.string().max(64).optional(),
});

export const ExtractedItemSchema = z.object({
  description: z.string().trim().min(1).max(200),
  quantity: z.number().positive().max(100000).nullable(),
  unit: z.string().trim().max(50).nullable(),
  variant: z.string().trim().max(120).nullable(),
  notes: z.array(z.string().trim().min(1).max(200)).max(15),
});

export const ExtractedIssueSchema = z.object({
  type: IssueTypeSchema,
  field: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(300),
  source_excerpt: z.string().trim().max(240).nullable(),
});

export const ExtractionDTOSchema = z.object({
  customer: z.object({
    name: z.string().trim().max(120).nullable(),
    contact: z.string().trim().max(80).nullable(),
  }),
  items: z.array(ExtractedItemSchema).max(50),
  fulfillment: z.object({
    type: FulfillmentTypeSchema,
    requested_date_text: z.string().trim().max(120).nullable(),
    requested_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    requested_time: z.string().trim().max(60).nullable(),
    address: z.string().trim().max(300).nullable(),
  }),
  special_instructions: z.array(z.string().trim().min(1).max(300)).max(20),
  issues: z.array(ExtractedIssueSchema).max(20),
  summary: z.string().trim().max(300).nullable(),
});

export type ExtractionDTO = z.infer<typeof ExtractionDTOSchema>;

export type ExtractErrorCode =
  | 'INVALID_JSON'
  | 'PAYLOAD_TOO_LARGE'
  | 'INPUT_EMPTY'
  | 'INPUT_TOO_LONG'
  | 'RATE_LIMITED'
  | 'RATE_LIMIT_UNAVAILABLE'
  | 'AI_TIMEOUT'
  | 'AI_INVALID_OUTPUT'
  | 'EXTRACTION_FAILED'
  | 'PROVIDER_NOT_CONFIGURED'
  | 'METHOD_NOT_ALLOWED';

export interface ExtractSuccessResponse {
  request_id: string;
  extraction: ExtractionDTO;
  meta: {
    latency_ms: number;
  };
}

export interface ExtractErrorResponse {
  error: {
    code: ExtractErrorCode;
    message: string;
    retryable: boolean;
    retry_after_seconds?: number;
  };
}

function emptyToNull(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  return trimmed.length === 0 ? null : trimmed;
}

function cleanStringArray(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((v): v is string => typeof v === 'string')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Normalizes minor LLM quirks (such as empty strings for nullable fields)
 * before running strict Zod validation.
 */
export function normalizeRawExtraction(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const obj = raw as Record<string, unknown>;

  if (
    !obj.customer ||
    typeof obj.customer !== 'object' ||
    Array.isArray(obj.customer) ||
    !obj.fulfillment ||
    typeof obj.fulfillment !== 'object' ||
    Array.isArray(obj.fulfillment) ||
    !Array.isArray(obj.items) ||
    !Array.isArray(obj.special_instructions) ||
    !Array.isArray(obj.issues)
  ) {
    return raw;
  }

  const customerRaw = obj.customer as Record<string, unknown>;
  const fulfillmentRaw = obj.fulfillment as Record<string, unknown>;

  return {
    customer: {
      name: emptyToNull(customerRaw.name),
      contact: emptyToNull(customerRaw.contact),
    },
    items: obj.items.map((item) => {
      if (!item || typeof item !== 'object') return item;
      const it = item as Record<string, unknown>;
      return {
        description: typeof it.description === 'string' ? it.description.trim() : it.description,
        quantity: typeof it.quantity === 'number' && Number.isFinite(it.quantity) ? it.quantity : null,
        unit: emptyToNull(it.unit),
        variant: emptyToNull(it.variant),
        notes: Array.isArray(it.notes) ? cleanStringArray(it.notes) : it.notes,
      };
    }),
    fulfillment: {
      type: fulfillmentRaw.type,
      requested_date_text: emptyToNull(fulfillmentRaw.requested_date_text),
      requested_date: emptyToNull(fulfillmentRaw.requested_date),
      requested_time: emptyToNull(fulfillmentRaw.requested_time),
      address: emptyToNull(fulfillmentRaw.address),
    },
    special_instructions: cleanStringArray(obj.special_instructions),
    issues: obj.issues.map((issue) => {
      if (!issue || typeof issue !== 'object') return issue;
      const iss = issue as Record<string, unknown>;
      return {
        type: iss.type,
        field: typeof iss.field === 'string' ? iss.field.trim() : iss.field,
        description: typeof iss.description === 'string' ? iss.description.trim() : iss.description,
        source_excerpt: emptyToNull(iss.source_excerpt),
      };
    }),
    summary: emptyToNull(obj.summary),
  };
}
