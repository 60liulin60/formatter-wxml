import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  // 格式化器只处理输入文本，测试无需加载项目环境变量。
  envDir: false,
  test: {
    // 旧脚本自带另一份格式化器，仅由原 Node.js 测试入口运行。
    exclude: [...configDefaults.exclude, 'test/formatter.test.js']
  }
});
