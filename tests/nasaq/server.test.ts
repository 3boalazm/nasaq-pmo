import { describe, expect, it } from 'vitest';
import { nasaqConfigured, resolveNasaqUrl } from '@/lib/nasaq/server';

const PRODUCTION = 'https://ai-dos.vercel.app';

describe('where the engine is', () => {
  it('is the address that was set, without a trailing slash', () => {
    expect(resolveNasaqUrl({ NASAQ_API_URL: 'http://localhost:8000/' })).toBe('http://localhost:8000');
    expect(resolveNasaqUrl({ NASAQ_API_URL: ' https://engine.example// ', VERCEL_ENV: 'production' })).toBe('https://engine.example');
  });

  it('defaults to the production engine for the production deployment only', () => {
    expect(resolveNasaqUrl({ VERCEL_ENV: 'production' })).toBe(PRODUCTION);
  });

  it.each([
    ['a preview deployment', { VERCEL_ENV: 'preview' }],
    ['vercel dev', { VERCEL_ENV: 'development' }],
    ['a local machine', {}],
    ['a local production build', { NODE_ENV: 'production' }],
    ['an empty address', { NASAQ_API_URL: '  ', VERCEL_ENV: 'preview' }],
  ])('has no default for %s', (_name, env) => {
    expect(resolveNasaqUrl(env)).toBe('');
    expect(resolveNasaqUrl(env)).not.toContain('ai-dos');
  });
});

describe('whether the engine is configured', () => {
  it('needs a key and an address', () => {
    expect(nasaqConfigured({ NASAQ_API_KEY: 'k', NASAQ_API_URL: 'http://localhost:8000' })).toBe(true);
    expect(nasaqConfigured({ NASAQ_API_KEY: 'k', VERCEL_ENV: 'production' })).toBe(true);
    expect(nasaqConfigured({ NASAQ_API_URL: 'http://localhost:8000' })).toBe(false);
    expect(nasaqConfigured({ VERCEL_ENV: 'production' })).toBe(false);
  });

  it('is not configured by a key alone outside production', () => {
    expect(nasaqConfigured({ NASAQ_API_KEY: 'k' })).toBe(false);
    expect(nasaqConfigured({ NASAQ_API_KEY: 'k', VERCEL_ENV: 'preview' })).toBe(false);
  });
});
