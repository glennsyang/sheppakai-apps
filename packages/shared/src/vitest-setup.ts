// With `isolate: false`, one file's mocks, fake clock or stubbed `fetch` would carry over to the
// next.
import { vi } from 'vitest';

vi.resetModules();
vi.restoreAllMocks();
vi.useRealTimers();
vi.unstubAllGlobals();
vi.unstubAllEnvs();
