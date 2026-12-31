import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WXMLFormatter } from '../src/formatter.ts';

// 直接加载项目示例，不依赖编译产物，也不覆盖旧脚本生成的输出。
const examples = new URL('./examples/', import.meta.url);
const expected = new URL('./expected/', import.meta.url);
const files = readdirSync(examples).filter(file => file.endsWith('.wxml')).sort();
const formatter = new WXMLFormatter();

describe.each(files)('%s', file => {
  const input = readFileSync(new URL(file, examples), 'utf8');

  it('与手写的预期排版逐字一致', () => {
    // 这两个示例的内容相同，共用一份预期结果，仍分别运行断言。
    const baseline = file === 'perfect-example.wxml' ? 'new-rules.wxml' : file;
    expect(formatter.format(input)).toBe(readFileSync(new URL(baseline, expected), 'utf8'));
  });

  it('保留标签、属性顺序、表达式、注释和正文', () => {
    // 原示例为单行，只还原排版新增的换行和自闭合空格，不全局压缩空白。
    const compact = formatter.format(input)
      .replace(/>\r?\n[ \t]*(?=<)/g, '>')
      .replace(/\r?\n[ \t]+(?=[\w:-]+=)/g, ' ')
      .replace(/ \/>/g, '/>');
    // 示例中允许转换的空标签只有 image，其他标签必须保持原有闭合方式。
    const original = input.replace(/(<image\b[^<>]*)><\/image>/g, '$1/>');
    expect(compact).toBe(original);
  });

  it('第二次格式化不再改变输出', () => {
    const once = formatter.format(input);
    expect(formatter.format(once)).toBe(once);
  });
});

describe('内容保护', () => {
  it('换行时保留无值属性、引号内空格和自定义组件的自闭合标记', () => {
    const input = '<image-card disabled title="A  B" data-id="1" hidden/>';
    const output = formatter.format(input);
    expect(output).toBe('<image-card\n  disabled\n  title="A  B"\n  data-id="1"\n  hidden />');
    expect(formatter.format(output)).toBe(output);
  });

  it('保持对象嵌套、比较运算及字符串中的双花括号不变', () => {
    // 字符串里的结束符不能截断外层表达式。
    const expression = "{{ { user: { label: a > b ? '}}' : 'A  B' } } }}";
    const input = '<text title="' + expression + '">  ' + expression + '  </text>';
    expect(formatter.format(input)).toBe(input);
  });

  it('只调整注释和 WXS 块外部的缩进，沿用 CRLF', () => {
    const comment = '<!-- <image></image> -->';
    const script = '<wxs module="m">\r\nvar flag = a < b && c > d;\r\nvar tag = "<view></view>";\r\n</wxs>';
    const input = '<view>' + comment + script + '</view>\r\n';
    const output = formatter.format(input);
    expect(output).toBe('<view>\r\n  ' + comment + '\r\n  ' + script + '\r\n</view>\r\n');
    expect(formatter.format(output)).toBe(output);
  });
});
