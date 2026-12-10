import { describe, expect, it, vi } from 'vitest';
import { createCitationLookup } from './citations';
import { Kv } from './kv';

const work = {
  type: 'journal-article',
  title: ['Attention is all you need'],
  author: [{ given: 'Ashish', family: 'Vaswani' }],
  issued: { 'date-parts': [[2017]] },
  DOI: '10.5555/3295222.3295349',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function setup(respond: (url: string) => Response | Promise<Response>, env: NodeJS.ProcessEnv = {}) {
  const kv = new Kv(null);
  const fetcher = vi.fn(async (url: string | URL | Request) => respond(String(url)));
  return { kv, fetcher, lookup: createCitationLookup(kv, env, fetcher as unknown as typeof fetch) };
}

describe('citation lookup', () => {
  it('rejects input that is not a DOI or arXiv id without calling out', async () => {
    const { lookup, fetcher } = setup(() => json({}));
    expect(await lookup('not an identifier')).toMatchObject({ ok: false, code: 'invalid' });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('turns a Crossref record into BibTeX and caches it', async () => {
    const { lookup, fetcher } = setup(() => json({ message: work }));
    const first = await lookup('https://doi.org/10.5555/3295222.3295349');
    expect(first).toMatchObject({ ok: true, kind: 'doi', id: '10.5555/3295222.3295349' });
    expect(first.ok && first.bibtex).toContain('Vaswani');
    await lookup('10.5555/3295222.3295349');
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('identifies itself to Crossref when CROSSREF_MAILTO is set', async () => {
    const { lookup, fetcher } = setup(() => json({ message: work }), {
      CROSSREF_API_URL: 'https://crossref.test/',
      CROSSREF_MAILTO: 'team@example.com',
    });
    await lookup('10.5555/3295222.3295349');
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://crossref.test/works/10.5555%2F3295222.3295349?mailto=team%40example.com');
    expect((init.headers as Record<string, string>)['User-Agent']).toContain('mailto:team@example.com');
  });

  it('reports a missing record separately from a failed request', async () => {
    expect(await setup(() => json({}, 404)).lookup('10.1000/missing')).toMatchObject({
      ok: false,
      code: 'not_found',
    });
    expect(await setup(() => json({}, 503)).lookup('10.1000/busy')).toMatchObject({ ok: false, code: 'network' });
    expect(await setup(() => Promise.reject(new Error('offline'))).lookup('arXiv:1706.03762')).toMatchObject({
      ok: false,
      code: 'network',
      error: expect.stringContaining('arXiv'),
    });
  });

  it('fetches again once a cached entry is older than a week', async () => {
    const { lookup, fetcher, kv } = setup(() => json({ message: work }));
    vi.useFakeTimers();
    try {
      await lookup('10.5555/3295222.3295349');
      vi.setSystemTime(Date.now() + 8 * 24 * 60 * 60 * 1000);
      await lookup('10.5555/3295222.3295349');
    } finally {
      vi.useRealTimers();
    }
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(await kv.get('citations', 'doi:10.5555/3295222.3295349')).not.toBeNull();
  });

  it('falls back to an expired copy when the service is down', async () => {
    let online = true;
    const { lookup, fetcher } = setup(() => (online ? json({ message: work }) : Promise.reject(new Error('down'))));
    vi.useFakeTimers();
    try {
      await lookup('10.5555/3295222.3295349');
      vi.setSystemTime(Date.now() + 30 * 24 * 60 * 60 * 1000);
      online = false;
      const result = await lookup('10.5555/3295222.3295349');
      expect(result).toMatchObject({ ok: true, kind: 'doi' });
    } finally {
      vi.useRealTimers();
    }
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
