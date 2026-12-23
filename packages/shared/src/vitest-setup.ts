// With `--no-isolate`, test files in one worker share a module cache, so a module loaded with one
// file's mocks would be reused by the next. Vitest runs this before every test file.
import { vi } from 'vitest';

vi.resetModules();
