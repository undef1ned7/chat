import { test } from 'node:test';
import { RuleTester } from 'eslint';
import rule from './fsd-boundaries.mjs';
const filename = (name) => `/workspace/apps/web/src/${name}.ts`;
test('FSD layer directions, relative imports, public APIs and re-exports', () => {
  new RuleTester().run('fsd-boundaries', rule, {
    valid: [
      { filename: filename('app/app'), code: "import { User } from '@/entities/user';" },
      {
        filename: filename('features/send/ui/button'),
        code: "import { send } from '../model/send';",
      },
      { filename: filename('shared/ui/button'), code: "import { cn } from '@/shared/lib/utils';" },
      {
        filename: filename('pages/home/ui'),
        code: "import { Send } from '@/features/send/index';",
      },
    ],
    invalid: [
      ...[
        ['shared/ui/button', '@/entities/user'],
        ['entities/user/model', '@/features/send'],
        ['features/send/model', '@/widgets/messages'],
        ['widgets/messages/ui', '@/pages/home'],
        ['pages/home/ui', '@/app/app'],
      ].map(([from, to]) => ({
        filename: filename(from),
        code: `import x from '${to}';`,
        errors: [{ messageId: 'upward' }],
      })),
      {
        filename: filename('shared/ui/button'),
        code: "import x from '../../features/send';",
        errors: [{ messageId: 'upward' }],
      },
      {
        filename: filename('app/app'),
        code: "import x from '@/features/send/model';",
        errors: [{ messageId: 'publicApi' }],
      },
      {
        filename: filename('app/app'),
        code: "export * from '@/pages/home/ui';",
        errors: [{ messageId: 'publicApi' }],
      },
      {
        filename: filename('app/app'),
        code: "import('@/entities/user/model');",
        errors: [{ messageId: 'publicApi' }],
      },
      {
        filename: filename('features/send/model'),
        code: "import x from '@/features/edit';",
        errors: [{ messageId: 'lateral' }],
      },
    ],
  });
});
