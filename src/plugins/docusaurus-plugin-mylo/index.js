/**
 * docusaurus-plugin-mylo
 *
 * Mylo ships on its own release stream, apart from Calico Enterprise, so its pages live
 * once in the top-level mylo/ directory. Thin stub pages in a Calico Enterprise version
 * import them as partials, which keeps one copy of the text however many versions show it.
 *
 * Docusaurus compiles MDX outside the content plugins' folders with a fallback loader that
 * runs none of our remark plugins, so $[var] tokens would reach the page as literal text.
 * This plugin compiles mylo/ with the remark plugins it is given. Variables resolve from
 * mylo/variables.js (see src/utils/getVariableByFilePath.js).
 */

import path from 'path';
import { createMDXLoaderRule } from '@docusaurus/mdx-loader';

export default async function myloPlugin(context, options) {
  const { siteDir, siteConfig } = context;

  // Built here because Docusaurus calls configureWebpack synchronously and ignores a Promise.
  const rule = await createMDXLoaderRule({
    include: [path.resolve(siteDir, 'mylo') + path.sep],
    options: {
      useCrossCompilerCache: siteConfig.future.faster.mdxCrossCompilerCache,
      admonitions: true,
      // Docusaurus unwraps an ES module's default export when it validates a content
      // plugin's options. This plugin's options skip that validation, so unwrap here.
      beforeDefaultRemarkPlugins: (options.beforeDefaultRemarkPlugins ?? []).map((p) => p.default ?? p),
      staticDirs: siteConfig.staticDirectories.map((dir) => path.resolve(siteDir, dir)),
      siteDir,
      // Everything in mylo/ is a partial. The pages that render it live in a version tree.
      isMDXPartial: () => true,
      isMDXPartialFrontMatterWarningDisabled: true,
      markdownConfig: siteConfig.markdown,
    },
  });

  return {
    name: 'docusaurus-plugin-mylo',
    configureWebpack() {
      return { module: { rules: [rule] } };
    },
  };
}
