import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Testing Library only unmounts by itself when afterEach is a global, and Vitest globals are off.
afterEach(cleanup);
