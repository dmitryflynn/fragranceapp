const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');
module.exports = defineConfig([expo, { ignores: ['dist/**','src/generated/**','viewer/**','scripts/**','.expo/**'] }, { rules: { 'react-hooks/exhaustive-deps': 'off', '@typescript-eslint/no-explicit-any': 'off', 'react/no-unescaped-entities': 'off' } }]);
