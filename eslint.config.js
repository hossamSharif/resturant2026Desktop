import js from '@eslint/js';
import tseslint from 'typescript-eslint';

/*
 * Layers 1 and 2 of the FR-007 / FR-011 enforcement described in research.md R3.
 * Layer 3 is scripts/check-tokens.mjs. All three run inside `pnpm build`.
 *
 * These are written as real rules rather than `no-restricted-syntax` regexes so
 * the failure message names the offending token and says what to do instead.
 * A rule nobody understands gets disabled; a rule that explains itself does not.
 */

// --- Layer 1: Tailwind arbitrary-value syntax -------------------------------
// text-[14px], bg-[#fff], w-[240px], p-[3px]. Every one of these is a value
// that exists outside theme.css, which is exactly what FR-007 forbids.
//
// T010 (feature 003, contract §4.1) required this extended to `rounded-[…]`
// and `shadow-[…]`. It already covers them: the utility name is matched as
// `[a-zA-Z][\w-]*`, not as an enumeration, so every arbitrary value is caught
// by construction and no new radius or shadow utility can slip past it.
// Verified against `rounded-[12px]`, `shadow-[0_1px_2px_rgba(0,0,0,.06)]` and
// `hover:rounded-[8px]` rather than assumed from reading the pattern.
const ARBITRARY_VALUE = /(?:^|[\s:])-?[a-zA-Z][\w-]*-\[[^\]]*\]/;

// --- Layer 2: physical directions -------------------------------------------
// The layout is RTL from the document root. A physical property is a defect
// (FR-011) that surfaces as a mirrored bug nobody can reproduce.
const PHYSICAL_UTILITY_PREFIX =
  /^-?(?:ml|mr|pl|pr|scroll-ml|scroll-mr|scroll-pl|scroll-pr|border-l|border-r|rounded-l|rounded-r|rounded-tl|rounded-tr|rounded-bl|rounded-br|inset-l|inset-r|left|right)(?:-|$)/;

const PHYSICAL_UTILITY_EXACT = new Set([
  'text-left',
  'text-right',
  'float-left',
  'float-right',
  'clear-left',
  'clear-right',
  'origin-left',
  'origin-right',
  'justify-left',
  'justify-right',
]);

//
// T011 (feature 003, FR-017, contract §4.2): the rule is already `error`, and
// this pattern is now the same set `scripts/check-tokens.mjs` applies to plain
// CSS files, so a physical property fails the build whether it is written in a
// stylesheet or in a template literal inside a component.
//
// The CSS half lives in check-tokens.mjs rather than here for one reason: this
// config has no CSS parser, and every `.css` file sits in its `ignores` list.
// Both run inside `pnpm build`, so FR-017's "MUST fail the build" holds either
// way; splitting it is a layering detail, not a weakening.
const PHYSICAL_CSS_PROPERTY =
  /(?<![\w-])(?:margin|padding|border|inset|scroll-margin|scroll-padding)-(?:left|right)(?:-[a-z]+)?\b|(?<![\w-])border-(?:top|bottom)-(?:left|right)-radius\b|(?:text-align|float|clear|transform-origin)\s*:\s*(?:left|right)\b/;

const PHYSICAL_STYLE_KEYS = new Set([
  'marginLeft',
  'marginRight',
  'paddingLeft',
  'paddingRight',
  'borderLeft',
  'borderRight',
  'borderLeftWidth',
  'borderRightWidth',
  'borderLeftColor',
  'borderRightColor',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomLeftRadius',
  'borderBottomRightRadius',
  'left',
  'right',
]);

/** Strip Tailwind variant prefixes (`hover:`, `md:`) to reach the utility. */
function baseUtility(token) {
  const lastColon = token.lastIndexOf(':');
  return lastColon === -1 ? token : token.slice(lastColon + 1);
}

/** Visit every string-ish node in the file, however it was written. */
function stringVisitor(check) {
  return {
    Literal(node) {
      if (typeof node.value === 'string') check(node, node.value);
    },
    TemplateElement(node) {
      const raw = node.value?.raw;
      if (typeof raw === 'string') check(node, raw);
    },
    JSXText(node) {
      check(node, node.value);
    },
  };
}

const tokenSystem = {
  rules: {
    'no-arbitrary-value': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Ban Tailwind arbitrary-value syntax. Add a token to src/styles/theme.css instead.',
        },
        schema: [],
        messages: {
          arbitrary:
            'Arbitrary value `{{match}}` puts a value outside src/styles/theme.css (FR-007). Add a named token to @theme and reference it.',
        },
      },
      create(context) {
        return stringVisitor((node, value) => {
          const match = ARBITRARY_VALUE.exec(value);
          if (match) {
            context.report({
              node,
              messageId: 'arbitrary',
              data: { match: match[0].trim() },
            });
          }
        });
      },
    },

    'no-physical-direction': {
      meta: {
        type: 'problem',
        docs: {
          description:
            'Ban physical-direction utilities and CSS properties. The layout is RTL; use logical properties.',
        },
        schema: [],
        messages: {
          utility:
            'Physical-direction utility `{{token}}` (FR-011). Use the logical equivalent — `ms-`/`me-`, `ps-`/`pe-`, `start-`/`end-`, `text-start`/`text-end`.',
          property:
            'Physical CSS property in `{{match}}` (FR-011). Use `margin-inline-start`, `padding-inline-end`, `inset-inline-start`, `text-align: start`.',
          styleKey:
            'Physical style property `{{key}}` (FR-011). Use the logical equivalent — `marginInlineStart`, `paddingInlineEnd`, `insetInlineStart`.',
        },
      },
      create(context) {
        const visitor = stringVisitor((node, value) => {
          const cssMatch = PHYSICAL_CSS_PROPERTY.exec(value);
          if (cssMatch) {
            context.report({
              node,
              messageId: 'property',
              data: { match: cssMatch[0] },
            });
            return;
          }
          for (const raw of value.split(/\s+/)) {
            if (!raw) continue;
            const token = baseUtility(raw);
            if (
              PHYSICAL_UTILITY_EXACT.has(token) ||
              PHYSICAL_UTILITY_PREFIX.test(token)
            ) {
              context.report({ node, messageId: 'utility', data: { token } });
              return;
            }
          }
        });

        return {
          ...visitor,
          Property(node) {
            const key =
              node.key.type === 'Identifier'
                ? node.key.name
                : node.key.type === 'Literal'
                  ? node.key.value
                  : undefined;
            if (typeof key === 'string' && PHYSICAL_STYLE_KEYS.has(key)) {
              context.report({ node, messageId: 'styleKey', data: { key } });
            }
          },
        };
      },
    },
  },
};

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'src-tauri/**',
      'playwright-report/**',
      'test-results/**',
      // theme.css is the token file by definition, and ESLint has no CSS
      // parser here. scripts/check-tokens.mjs is what guards CSS.
      '**/*.css',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Node-executed files: the token check, the config files, the specs.
    files: [
      'scripts/**/*.{js,mjs,cjs}',
      '*.config.{ts,js,mjs}',
      'tests/**/*.ts',
    ],
    languageOptions: {
      globals: {
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        Buffer: 'readonly',
        __dirname: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
  },
  {
    // The two mechanical rules bind to application source only. Config files
    // and the token check itself necessarily name the patterns they ban.
    files: ['src/**/*.{ts,tsx,js,jsx}'],
    plugins: { 'token-system': tokenSystem },
    rules: {
      'token-system/no-arbitrary-value': 'error',
      'token-system/no-physical-direction': 'error',
    },
  },
  {
    /*
     * --- Layer 4: the IPC boundary (plan.md Deviation 2, Principle I) -------
     *
     * `src/lib/ipc.ts` is the ONLY module permitted to import
     * `@tauri-apps/api`. One boundary means one mock point for layer 1
     * (`window.__POS_IPC__`), one place the command contract in
     * contracts/commands.md is stated, and one file to read to know the whole
     * surface the frontend can reach.
     *
     * A second importer is not a shortcut — it is a second, undocumented
     * contract, and it is how the mocked suite and the real application start
     * disagreeing about what exists.
     *
     * Written as `no-restricted-imports` rather than a custom rule because the
     * built-in message field already says what to do instead, which is the
     * property the two `token-system` rules above were hand-written to get.
     */
    files: ['src/**/*.{ts,tsx,js,jsx}'],
    ignores: ['src/lib/ipc.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@tauri-apps/api', '@tauri-apps/api/*'],
              message:
                'Only src/lib/ipc.ts may import @tauri-apps/api (Constitution I, plan.md Deviation 2). ' +
                'Add a typed function to that module against contracts/commands.md and import it from there.',
            },
          ],
        },
      ],
    },
  },
);
