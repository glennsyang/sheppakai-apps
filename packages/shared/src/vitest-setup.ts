// With `isolate: false`, test files in one worker share a module cache and globals, so one file's
// mocked modules, fake clock or stubbed `fetch` would carry over to the next. Vitest runs this
// before every test file.
import { vi } from 'vitest';

vi.resetModules();
vi.restoreAllMocks();
vi.useRealTimers();
vi.unstubAllGlobals();
vi.unstubAllEnvs();
