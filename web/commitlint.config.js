export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'refactor',
        'test',
        'docs',
        'chore',
        'style',
        'perf',
        'ci',
        'build',
        'revert',
        'checkpoint',
        'wip',
      ],
    ],
    'subject-min-length': [2, 'always', 4],
    'header-max-length': [2, 'always', 100],
  },
};
