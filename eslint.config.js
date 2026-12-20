const expoConfig = require('eslint-config-expo/flat');

module.exports = [
  ...expoConfig,
  {
    ignores: [
      'dist/*',
      '.expo/*',
      'node_modules/*',
      'coverage/*',
      // Deno code: checked with `deno check` / `deno lint` instead (see docs/17).
      'supabase/functions/**/index.ts',
      'supabase/functions/_shared/runtime.ts',
    ],
  },
  {
    // All environment access must go through the validated config module.
    files: ['src/**/*.{ts,tsx}', 'app.config.ts'],
    ignores: ['src/config/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message:
            'Read configuration through src/config (validated). Do not access process.env directly.',
        },
      ],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
];
