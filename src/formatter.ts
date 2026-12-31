import { defaultOptions, FormatOptions } from './config';
import { Span, WxmlNode, WxmlParser } from './parser';
import { WxmlPrinter } from './printer';

// 选区只能覆盖完整的同级节点，防止把属性、注释或 WXS 内的片段误当成标签。
function selectedNodes(nodes: WxmlNode[], start: number, end: number): WxmlNode[] {
  while (nodes.length) {
    const first = nodes.findIndex(node => node.end > start);
    if (first < 0) {
      break;
    }
    const node = nodes[first];
    if (node.start === start) {
      const last = nodes.findIndex(item => item.end === end);
      if (last >= first && node.kind !== 'text' && nodes[last].kind !== 'text') {
        return nodes.slice(first, last + 1);
      }
      break;
    }
    if (node.kind !== 'element' || end >= node.end) {
      break;
    }
    nodes = node.children;
  }
  return [];
}

export class WXMLFormatter {
  constructor(private readonly options: FormatOptions = defaultOptions) {}

  // 全文和选区共用一次解析，独立调用时沿用输入文件的换行符。
  public format(text: string, range?: Span, eol = text.includes('\r\n') ? '\r\n' : '\n'): string {
    const nodes = new WxmlParser(text).parse();
    const printer = new WxmlPrinter(this.options, eol);
    if (!range || (range.start === 0 && range.end === text.length)) {
      return printer.print(nodes);
    }

    // 保留选区两端的原始空白，不把下一行的缩进算进最后一个标签。
    const selected = text.slice(range.start, range.end);
    const content = selected.trim();
    if (!content) {
      return selected;
    }
    const start = range.start + selected.indexOf(content);
    const end = start + content.length;
    const siblings = selectedNodes(nodes, start, end);
    if (!siblings.length) {
      return selected;
    }

    // 第一行可能在选区外已有缩进，只有后续换行才需要补齐基础缩进。
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const prefix = text.slice(lineStart, start);
    const baseIndent = prefix.match(/^[ \t]*/)?.[0] ?? '';
    const formatted = printer.print(siblings, baseIndent, prefix.length);
    return text.slice(range.start, start) + formatted + text.slice(end, range.end);
  }
}
