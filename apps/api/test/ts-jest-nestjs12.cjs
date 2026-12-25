const tsJest = require('ts-jest').default;

const baseTransformer = tsJest.createTransformer({
  tsconfig: {
    allowJs: true,
    module: 'CommonJS',
    moduleResolution: 'node',
    ignoreDeprecations: '6.0',
    target: 'ES2022',
    emitDecoratorMetadata: true,
    experimentalDecorators: true,
    esModuleInterop: true,
    skipLibCheck: true,
  },
  diagnostics: false,
});

module.exports = {
  getCacheKey(sourceText, sourcePath, options) {
    return baseTransformer.getCacheKey(sourceText, sourcePath, options) + ':nestjs12-v2';
  },
  process(sourceText, sourcePath, options) {
    let patched = sourceText;
    if (patched.includes('import.meta.url')) {
      // ESM packages that declare `const require = createRequire(import.meta.url)`
      // clash with Jest's CommonJS `require` parameter once transpiled to CJS.
      patched = patched.replace(
        /\b(?:const|let|var)\s+require\s*=\s*[^;\n]*createRequire\s*\(\s*import\.meta\.url\s*\)\s*;?/g,
        '/* CJS require already in scope */'
      );
      patched = patched.replace(
        /import\.meta\.url/g,
        "require('node:url').pathToFileURL(__filename).href"
      );
    }
    return baseTransformer.process(patched, sourcePath, options);
  },
};
