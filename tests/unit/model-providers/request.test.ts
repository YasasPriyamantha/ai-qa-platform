/**
 * Tests for request tool-schema type guards.
 */

import { describe, it, expect } from 'vitest';
import {
  createCanonicalSchema,
  isCanonicalSchema,
  isExternalToolSchema,
  z,
  type ExternalToolSchema,
} from '../../../src/model-providers/index.js';

// Helper to create a minimal canonical schema for tool parameters
function createToolParameters(props: Record<string, unknown> = {}) {
  return createCanonicalSchema({
    id: `tool-params-${Date.now()}-${Math.random()}`,
    version: 1,
    zodSchema: z.object(
      Object.fromEntries(
        Object.entries(props).map(([key]) => [key, z.string()])
      )
    ),
  });
}

// Helper to create a valid external tool schema
function createExternalToolSchema(
  source: string = 'mcp:test',
  jsonSchema: Record<string, unknown> = { type: 'object' }
): ExternalToolSchema {
  return {
    kind: 'external_json_schema',
    source,
    jsonSchema,
  };
}

describe('isExternalToolSchema type guard', () => {
  it('returns true for valid external tool schema', () => {
    const schema = createExternalToolSchema('mcp:test', { type: 'object' });
    expect(isExternalToolSchema(schema)).toBe(true);
  });

  it('returns false for canonical schema', () => {
    const schema = createToolParameters();
    expect(isExternalToolSchema(schema)).toBe(false);
  });

  it('returns false for plain object', () => {
    expect(isExternalToolSchema({ type: 'object' })).toBe(false);
  });

  it('returns false for null', () => {
    expect(isExternalToolSchema(null)).toBe(false);
  });

  it('returns false for undefined', () => {
    expect(isExternalToolSchema(undefined)).toBe(false);
  });
});

describe('isCanonicalSchema type guard (re-exported)', () => {
  it('returns true for genuine canonical schema', () => {
    const schema = createToolParameters();
    expect(isCanonicalSchema(schema)).toBe(true);
  });

  it('returns false for external tool schema', () => {
    const schema = createExternalToolSchema();
    expect(isCanonicalSchema(schema)).toBe(false);
  });

  it('returns false for plain JSON Schema object', () => {
    const plainSchema = { type: 'object', properties: {} };
    expect(isCanonicalSchema(plainSchema)).toBe(false);
  });

  it('returns false for look-alike fake canonical schema', () => {
    const fakeSchema = {
      id: 'fake',
      version: 1,
      zodSchema: z.object({ name: z.string() }),
      toJsonSchema: () => ({ success: true, jsonSchema: { type: 'object' } }),
    };
    expect(isCanonicalSchema(fakeSchema)).toBe(false);
  });
});
