import { defineConfig, devices } from '@playwright/test';
import config from './playwright.config';

export default defineConfig({
  ...config,
  testMatch: '**/*.visual.ts',
  projects: [{
    name: 'chromium',
    use: { ...devices['Desktop Chrome'], reducedMotion: 'reduce', trace: 'off' },
  }],
});
