/**
 * Tests for conversation message types and helpers.
 *
 * Tests message creation helpers.
 */

import { describe, it, expect } from 'vitest';
import {
  userMessage,
  toolResultMessage,
} from '../../../src/model-providers/index.js';

describe('Message creation helpers', () => {
  describe('userMessage', () => {
    it('creates a simple user message', () => {
      const msg = userMessage('Hello');

      expect(msg.role).toBe('user');
      expect(msg.content).toBe('Hello');
      expect(msg.name).toBeUndefined();
    });

    it('creates a user message with name', () => {
      const msg = userMessage('Hello', 'Alice');

      expect(msg.role).toBe('user');
      expect(msg.content).toBe('Hello');
      expect(msg.name).toBe('Alice');
    });
  });

  describe('toolResultMessage', () => {
    it('creates a simple tool result', () => {
      const msg = toolResultMessage('call_123', 'get_weather', 'Sunny, 72°F');

      expect(msg.role).toBe('tool');
      expect(msg.toolCallId).toBe('call_123');
      expect(msg.toolName).toBe('get_weather');
      expect(msg.content).toBe('Sunny, 72°F');
      expect(msg.isError).toBeUndefined();
    });

    it('creates a tool result with error', () => {
      const msg = toolResultMessage('call_456', 'api_call', 'Connection refused', true);

      expect(msg.role).toBe('tool');
      expect(msg.toolCallId).toBe('call_456');
      expect(msg.toolName).toBe('api_call');
      expect(msg.content).toBe('Connection refused');
      expect(msg.isError).toBe(true);
    });

    it('creates a tool result with content array', () => {
      const content = [
        { type: 'text' as const, text: 'Result data' },
        { type: 'text' as const, text: 'Additional info' },
      ];
      const msg = toolResultMessage('call_789', 'multi_result', content);

      expect(msg.role).toBe('tool');
      expect(msg.content).toEqual(content);
    });

    it('preserves content item ordering in tool results', () => {
      // Per Task 3.2: Tool results support ordered typed content items
      const content = [
        { type: 'text' as const, text: 'First item' },
        { type: 'text' as const, text: 'Second item' },
        { type: 'text' as const, text: 'Third item' },
      ];
      const msg = toolResultMessage('call_order', 'ordered_tool', content);

      // Content must preserve exact order
      expect(Array.isArray(msg.content)).toBe(true);
      const contentArray = msg.content as readonly { type: string; text: string }[];
      expect(contentArray[0].text).toBe('First item');
      expect(contentArray[1].text).toBe('Second item');
      expect(contentArray[2].text).toBe('Third item');
    });
  });
});
