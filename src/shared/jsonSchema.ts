/**
 * Strict JSON Schema representation of ExtractionDTOSchema for LLM
 * structured output modes (OpenAI json_schema / Gemini responseSchema).
 */
export const EXTRACTION_OUTPUT_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'customer',
    'items',
    'fulfillment',
    'special_instructions',
    'issues',
    'summary',
  ],
  properties: {
    customer: {
      type: 'object',
      additionalProperties: false,
      required: ['name', 'contact'],
      properties: {
        name: { type: ['string', 'null'] },
        contact: { type: ['string', 'null'] },
      },
    },
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['description', 'quantity', 'unit', 'variant', 'notes'],
        properties: {
          description: { type: 'string' },
          quantity: { type: ['number', 'null'] },
          unit: { type: ['string', 'null'] },
          variant: { type: ['string', 'null'] },
          notes: {
            type: 'array',
            items: { type: 'string' },
          },
        },
      },
    },
    fulfillment: {
      type: 'object',
      additionalProperties: false,
      required: [
        'type',
        'requested_date_text',
        'requested_date',
        'requested_time',
        'address',
      ],
      properties: {
        type: {
          type: 'string',
          enum: ['delivery', 'pickup', 'unknown'],
        },
        requested_date_text: { type: ['string', 'null'] },
        requested_date: { type: ['string', 'null'] },
        requested_time: { type: ['string', 'null'] },
        address: { type: ['string', 'null'] },
      },
    },
    special_instructions: {
      type: 'array',
      items: { type: 'string' },
    },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'field', 'description', 'source_excerpt'],
        properties: {
          type: {
            type: 'string',
            enum: [
              'missing_detail',
              'conflict',
              'ambiguous_date',
              'uncertain_quantity',
              'other',
            ],
          },
          field: { type: 'string' },
          description: { type: 'string' },
          source_excerpt: { type: ['string', 'null'] },
        },
      },
    },
    summary: { type: ['string', 'null'] },
  },
} as const;
