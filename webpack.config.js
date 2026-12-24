const path = require('path');
const webpack = require('webpack');
const CopyPlugin = require('copy-webpack-plugin');
const { normalizeTarget, manifestForTarget, assertEnvTargetNotEmpty } = require('./scripts/manifest-target');

// 目标浏览器：默认 chrome（Chrome / Edge，产出 dist/）；--env target=firefox 产出 dist-firefox/。
// 不生成 source map（devtool: false），verify:dist 会检查。
module.exports = (env, argv) => {
  assertEnvTargetNotEmpty(process.argv);
  const target = normalizeTarget(env && env.target);
  const mode = argv.mode || 'development';
  return {
    mode,
    devtool: false,
    entry: {
      background: './src/background/index.js',
      content: './src/content/index.js',
      // PDF 快速解析：只在用户点按钮时注入（pdf.js 约 1 MB）
      'pdf-fast': './src/content/pdf-fast.js',
      popup: './src/ui/popup/popup.js',
      options: './src/ui/options/options.js',
      welcome: './src/ui/welcome/welcome.js',
      preview: './src/ui/preview/preview.js',
      ...(target === 'chrome' ? { offscreen: './src/offscreen/offscreen.js' } : {}),
    },
    output: {
      path: path.resolve(__dirname, target === 'firefox' ? 'dist-firefox' : 'dist'),
      filename: '[name].js',
      clean: true,
    },
    module: {
      rules: [
        {
          test: /\.js$/,
          exclude: /node_modules/,
          use: { loader: 'babel-loader' },
        },
      ],
    },
    optimization: {
      nodeEnv: false,
      // 不压缩：AMO 审核要能读懂产物并复现构建（cross-browser-plan §4）
      minimize: false,
      splitChunks: false,
    },
    performance: { hints: false },
    plugins: [
      // 第三方库（pdf.js）里自带的 sourceMappingURL 注释指向不存在的 .map：去掉（verify:dist 不允许）
      {
        apply: (compiler) => compiler.hooks.thisCompilation.tap('StripSourceMapComments', (compilation) => {
          compilation.hooks.processAssets.tap({ name: 'StripSourceMapComments', stage: webpack.Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE }, (assets) => {
            for (const name of Object.keys(assets)) {
              if (!name.endsWith('.js')) continue;
              const src = assets[name].source().toString();
              if (/[#@]\s*sourceMappingURL=/.test(src)) {
                compilation.updateAsset(name, new webpack.sources.RawSource(src.replace(/^\s*\/\/[#@]\s*sourceMappingURL=.*$/gm, '')));
              }
            }
          });
        }),
      },
      new webpack.DefinePlugin({
        'process.env.NODE_ENV': JSON.stringify(mode),
        __BUILD_TARGET__: JSON.stringify(target),
      }),
      new CopyPlugin({
        patterns: [
          {
            from: 'src/manifest.json',
            to: 'manifest.json',
            transform: (content) => JSON.stringify(manifestForTarget(JSON.parse(content.toString()), target), null, 2) + '\n',
          },
          { from: 'src/_locales', to: '_locales' },
          { from: 'src/ui/popup/popup.html', to: 'popup.html' },
          { from: 'src/ui/popup/popup.css', to: 'popup.css' },
          { from: 'src/ui/welcome/welcome.html', to: 'welcome.html' },
          { from: 'src/ui/preview/preview.html', to: 'preview.html' },
          { from: 'src/ui/shared/preview.css', to: 'preview.css' },
          { from: 'src/ui/options/options.html', to: 'options.html' },
          { from: 'src/ui/options/options.css', to: 'options.css' },
          ...(target === 'chrome' ? [{ from: 'src/offscreen/offscreen.html', to: 'offscreen.html' }] : []),
          { from: 'src/ui/shared/ui-v3.css', to: 'ui-v3.css' },
          { from: 'assets/icon-*.png', to: 'assets/[name][ext]' },
          // 弹窗和设置页标题旁的标志用矢量母版（icon.svg）；icon-16.svg 是 16px 手调版，只作设计源文件，不打包
          { from: 'assets/icon.svg', to: 'assets/icon.svg' },
        ],
      }),
    ],
    resolve: {
      extensions: ['.js'],
      alias: {
        '@': path.resolve(__dirname, 'src'),
        '@core': path.resolve(__dirname, 'src/core'),
        '@utils': path.resolve(__dirname, 'src/utils'),
        '@config': path.resolve(__dirname, 'src/config'),
        // vendored arxiv-md pdf-parse-core（vendor/pdf-parse-core/README.md）
        '@pdf-core': path.resolve(__dirname, 'vendor/pdf-parse-core/src'),
      },
    },
  };
};
