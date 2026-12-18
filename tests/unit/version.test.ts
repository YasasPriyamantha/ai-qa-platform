import { describe, it, expect } from 'vitest';
import { VERSION } from '../../src/application/version.js';

describe('version', () => {
  it('should export version constant', () => {
    expect(VERSION).toBe('0.1.0');
  });
});
