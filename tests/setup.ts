import { cleanup } from '@testing-library/preact';
import { afterEach } from 'vitest';

// @testing-library/preact only auto-cleans when test globals are enabled; they are not.
afterEach(() => cleanup());
