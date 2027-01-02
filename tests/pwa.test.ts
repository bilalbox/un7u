import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyUpdate, attachPwa, pwa } from '../src/lib/pwa.svelte';

class MockServiceWorker extends EventTarget {
  state: ServiceWorkerState;
  postMessage = vi.fn<(message: unknown) => void>();

  constructor(state: ServiceWorkerState) {
    super();
    this.state = state;
  }

  setState(next: ServiceWorkerState): void {
    this.state = next;
    this.dispatchEvent(new Event('statechange'));
  }
}

class MockRegistration extends EventTarget {
  installing: MockServiceWorker | null = null;
  waiting: MockServiceWorker | null = null;
  active: MockServiceWorker | null = null;

  triggerUpdateFound(worker: MockServiceWorker): void {
    this.installing = worker;
    this.dispatchEvent(new Event('updatefound'));
  }
}

class MockContainer extends EventTarget {
  controller: MockServiceWorker | null;
  registration: MockRegistration;
  ready: Promise<MockRegistration>;
  register = vi.fn(async () => this.registration);

  constructor(controller: MockServiceWorker | null, registration = new MockRegistration()) {
    super();
    this.controller = controller;
    this.registration = registration;
    this.ready = Promise.resolve(registration);
  }

  emitControllerChange(next: MockServiceWorker | null): void {
    this.controller = next;
    this.dispatchEvent(new Event('controllerchange'));
  }
}

function asContainer(mock: MockContainer): ServiceWorkerContainer {
  return mock as unknown as ServiceWorkerContainer;
}

/** The rules of an update are tested in pwakit. This is how the app is wired to them. */
describe('PWA updates', () => {
  async function attach(container: MockContainer) {
    const reload = vi.fn();
    await attachPwa(asContainer(container), {
      container,
      page: Object.assign(new EventTarget(), { visibilityState: 'visible' }),
      online: () => true,
      reload,
    });
    return reload;
  }

  function withActive(): MockContainer {
    const worker = new MockServiceWorker('activated');
    const registration = new MockRegistration();
    registration.active = worker;
    return new MockContainer(worker, registration);
  }

  it('stores the app on a first visit, without an update or a reload', async () => {
    const container = new MockContainer(null);
    const reload = await attach(container);
    expect(pwa).toMatchObject({ offlineReady: true, update: 'idle' });

    const worker = new MockServiceWorker('installing');
    container.registration.triggerUpdateFound(worker);
    worker.setState('installed');
    container.registration.active = worker;
    container.emitControllerChange(worker);
    worker.setState('activated');
    expect(pwa.update).toBe('idle');
    expect(reload).not.toHaveBeenCalled();
  });

  it('offers an update, and reloads once when it is accepted', async () => {
    const container = withActive();
    const reload = await attach(container);
    const next = new MockServiceWorker('installing');
    container.registration.triggerUpdateFound(next);
    container.registration.waiting = next;
    next.setState('installed');
    expect(pwa.update).toBe('ready');

    applyUpdate();
    expect(next.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    container.emitControllerChange(next);
    next.setState('activated');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does not cut a lesson short when another tab updates', async () => {
    const container = withActive();
    const reload = await attach(container);
    container.emitControllerChange(new MockServiceWorker('activated'));
    expect(reload).not.toHaveBeenCalled();
    expect(pwa.update).toBe('ready');
    applyUpdate();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('has no update to offer where registering fails', async () => {
    const container = withActive();
    container.register.mockRejectedValueOnce(new Error('blocked'));
    await attach(container);
    expect(pwa).toMatchObject({ offlineReady: false, update: 'unavailable' });
  });
});

describe('Service Worker navigation scope', () => {
  let swLoadId = 0;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function loadSw() {
    const listeners = new Map<string, (event: unknown) => void>();
    const indexResponse = new Response('<html>cached-index</html>', { status: 200 });
    const assetResponse = new Response('console.log("cached-asset")', { status: 200 });
    const networkResponse = new Response('not-found', { status: 404 });

    const matchSpy = vi.fn(async (req: Request | string) => {
      if (req === './') return indexResponse;
      if (typeof req !== 'string' && req.url === 'https://un7u.23p.dev/sub/assets/app.js') {
        return assetResponse;
      }
      return undefined;
    });

    const mockCaches = {
      open: vi.fn(async () => ({
        addAll: vi.fn(async () => {}),
        match: matchSpy,
      })),
      keys: vi.fn(async () => []),
      delete: vi.fn(async () => true),
    };

    const mockFetch = vi.fn(async () => networkResponse);

    const mockSelf = {
      __PRECACHE__: ['./'],
      __VERSION__: 'test',
      location: { origin: 'https://un7u.23p.dev' },
      registration: { scope: 'https://un7u.23p.dev/sub/' },
      clients: { claim: vi.fn(async () => {}) },
      skipWaiting: vi.fn(async () => {}),
      addEventListener: (type: string, listener: (event: unknown) => void) => {
        listeners.set(type, listener);
      },
    };

    vi.stubGlobal('self', mockSelf);
    vi.stubGlobal('caches', mockCaches);
    vi.stubGlobal('fetch', mockFetch);

    const swUrl = `${new URL('../src/sw.ts', import.meta.url).href}?t=${++swLoadId}`;
    await import(/* @vite-ignore */ swUrl);

    async function dispatchFetch(url: string, options: { mode?: RequestMode; method?: string } = {}) {
      const fetchHandler = listeners.get('fetch');
      expect(fetchHandler).toBeDefined();

      const request = {
        url,
        method: options.method ?? 'GET',
        mode: options.mode ?? 'cors',
      } as Request;

      let responsePromise: Promise<Response> | undefined;
      fetchHandler!({
        request,
        respondWith(promise: Promise<Response>) {
          responsePromise = promise;
        },
      });

      const response = responsePromise ? await responsePromise : undefined;
      return { response, request };
    }

    return { listeners, mockSelf, dispatchFetch, matchSpy, mockFetch, indexResponse, assetResponse, networkResponse };
  }

  it('takes over when asked, in the words of this version and of earlier ones', async () => {
    const { listeners, mockSelf } = await loadSw();
    const say = (data: unknown) => listeners.get('message')!({ data });
    say({ type: 'other' });
    say(undefined);
    expect(mockSelf.skipWaiting).not.toHaveBeenCalled();
    say({ type: 'SKIP_WAITING' });
    say('skip-waiting');
    expect(mockSelf.skipWaiting).toHaveBeenCalledTimes(2);
  });

  it('serves cached ./ for app root and index.html navigations within scope', async () => {
    for (const url of [
      'https://un7u.23p.dev/sub/',
      'https://un7u.23p.dev/sub/index.html',
      'https://un7u.23p.dev/sub',
    ]) {
      const { dispatchFetch, matchSpy, mockFetch, indexResponse } = await loadSw();
      const { response } = await dispatchFetch(url, { mode: 'navigate' });

      expect(response).toBe(indexResponse);
      expect(matchSpy).toHaveBeenCalledWith('./');
      expect(mockFetch).not.toHaveBeenCalled();
    }
  });

  it('falls through to fetch() for unknown nested navigation paths', async () => {
    const { dispatchFetch, matchSpy, mockFetch, networkResponse } = await loadSw();
    const { response, request } = await dispatchFetch('https://un7u.23p.dev/sub/unknown/nested', {
      mode: 'navigate',
    });

    expect(response).toBe(networkResponse);
    expect(matchSpy).not.toHaveBeenCalledWith('./');
    expect(matchSpy).toHaveBeenCalledWith(request, { ignoreSearch: true, ignoreVary: true });
    expect(mockFetch).toHaveBeenCalledWith(request);
  });

  it('serves precached assets with ignoreSearch and ignoreVary', async () => {
    const { dispatchFetch, matchSpy, mockFetch, assetResponse } = await loadSw();
    const { response, request } = await dispatchFetch('https://un7u.23p.dev/sub/assets/app.js', {
      mode: 'no-cors',
    });

    expect(response).toBe(assetResponse);
    expect(matchSpy).toHaveBeenCalledWith(request, { ignoreSearch: true, ignoreVary: true });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('ignores cross-origin and non-GET requests', async () => {
    const { dispatchFetch, matchSpy, mockFetch } = await loadSw();
    const crossOrigin = await dispatchFetch('https://other.example.com/sub/', { mode: 'navigate' });
    const postRequest = await dispatchFetch('https://un7u.23p.dev/sub/', {
      mode: 'navigate',
      method: 'POST',
    });

    expect(crossOrigin.response).toBeUndefined();
    expect(postRequest.response).toBeUndefined();
    expect(matchSpy).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});

describe('Service Worker install', () => {
  let swLoadId = 0;

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Node's `Request` refuses relative URLs. */
  class MockRequest {
    constructor(
      readonly url: string,
      readonly init: RequestInit = {},
    ) {}
    get cache(): RequestCache | undefined {
      return this.init.cache;
    }
  }

  const FILES = ['./', 'assets/same-aaaa.js', 'assets/new-bbbb.js', 'icon.svg', 'manifest.webmanifest'];

  /** Installs the version `test` over the given caches, each a map from URL to response. */
  async function install(
    older: Record<string, Record<string, Response>> = {},
    addAll: (requests: MockRequest[]) => Promise<void> = async () => {},
  ) {
    const listeners = new Map<string, (event: unknown) => void>();
    const addAllSpy = vi.fn(addAll);
    const put = vi.fn(async (_url: string, _response: Response) => {});
    const open = vi.fn(async (name: string) => ({
      addAll: addAllSpy,
      put,
      match: async (url: string) => older[name]?.[url],
    }));

    vi.stubGlobal('self', {
      __PRECACHE__: FILES,
      __VERSION__: 'test',
      addEventListener: (type: string, listener: (event: unknown) => void) => {
        listeners.set(type, listener);
      },
    });
    vi.stubGlobal('caches', { open, keys: async () => [...Object.keys(older), 'nahw-test'] });
    vi.stubGlobal('Request', MockRequest);

    const swUrl = `${new URL('../src/sw.ts', import.meta.url).href}?install=${++swLoadId}`;
    await import(/* @vite-ignore */ swUrl);

    let installed: Promise<unknown> | undefined;
    listeners.get('install')!({
      waitUntil(promise: Promise<unknown>) {
        installed = promise;
      },
    });

    const fetched = () => addAllSpy.mock.calls.flatMap(([requests]) => requests);
    return { installed: installed!, fetched, put };
  }

  it('fetches every file past the HTTP cache when there is no older version', async () => {
    const { installed, fetched, put } = await install();
    await installed;

    expect(fetched().map((request) => request.url)).toEqual(FILES);
    expect(fetched().every((request) => request.cache === 'reload')).toBe(true);
    expect(put).not.toHaveBeenCalled();
  });

  it('copies an unchanged file of assets/ from the older version and fetches a new one', async () => {
    const same = new Response('same');
    const { installed, fetched, put } = await install({ 'nahw-old': { 'assets/same-aaaa.js': same } });
    await installed;

    expect(put.mock.calls).toEqual([['assets/same-aaaa.js', same]]);
    const urls = fetched().map((request) => request.url);
    expect(urls).not.toContain('assets/same-aaaa.js');
    expect(urls).toContain('assets/new-bbbb.js');
  });

  it('always fetches the files that keep their names', async () => {
    const { installed, fetched, put } = await install({
      'nahw-old': {
        './': new Response('old'),
        'icon.svg': new Response('old'),
        'manifest.webmanifest': new Response('old'),
      },
    });
    await installed;

    expect(put).not.toHaveBeenCalled();
    expect(fetched().map((request) => request.url)).toEqual(FILES);
  });

  it('does not copy from a cache of another name, nor a response that is not ok', async () => {
    const { installed, fetched, put } = await install({
      'other-1': { 'assets/same-aaaa.js': new Response('other') },
      'nahw-old': { 'assets/new-bbbb.js': new Response('missing', { status: 404 }) },
    });
    await installed;

    expect(put).not.toHaveBeenCalled();
    expect(fetched().map((request) => request.url)).toEqual(FILES);
  });

  it('fails the install if a file cannot be fetched', async () => {
    const { installed } = await install({}, async () => {
      throw new TypeError('Failed to fetch');
    });

    await expect(installed).rejects.toThrow('Failed to fetch');
  });
});
