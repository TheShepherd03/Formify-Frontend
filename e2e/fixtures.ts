import { test as base } from '@playwright/test';
import { MockApi } from './support/mock-api';

/** Every test gets a fresh mock API already attached to its page. */
export const test = base.extend<{ api: MockApi }>({
  api: async ({ page }, use) => {
    const api = new MockApi();
    await api.install(page);
    await use(api);
  },
});

export { expect } from '@playwright/test';
