import type { FormatOptions } from './config';
import type { Attribute, ElementNode, WxmlNode } from './parser';

// 沿用原有排序优先级，末尾为冒号或连字符的项匹配同组属性。
const attributeOrder = [
  'id', 'class', 'style', 'wx:if', 'wx:elif', 'wx:else',
  'wx:for', 'wx:for-item', 'wx:for-index', 'wx:key', 'src', 'mode',
  'data-', 'bind:', 'catch:', 'capture-bind:', 'capture-catch:'
];

function priority(name: string): number {
  const index = attributeOrder.findIndex(key =>
    key.endsWith(':') || key.endsWith('-') ? name.startsWith(key) : name === key
  );
  return index < 0 ? attributeOrder.length : index;
}

function compareAttributes(a: Attribute, b: Attribute): number {
  return priority(a.name) - priority(b.name) || a.name.localeCompare(b.name);
}

export class WxmlPrinter {
  // 每次输出独立累积片段与列号，长行判断包含嵌套缩进及前面的内联内容。
  private readonly parts: string[] = [];
  private column = 0;
  private readonly indentUnit: string;
  private readonly selfClosingTags: Set<string>;
  private readonly blockTags: Set<string>;
  private readonly inlineTags: Set<string>;

  constructor(private readonly options: FormatOptions, private readonly eol: string) {
    this.indentUnit = ' '.repeat(options.indentSize);
    this.selfClosingTags = new Set(options.selfClosingTags);
    this.blockTags = new Set(options.blockTags);
    this.inlineTags = new Set(options.inlineTags);
  }

  public print(nodes: WxmlNode[], baseIndent = '', firstColumn = 0): string {
    this.column = firstColumn;
    this.printChildren(nodes, baseIndent);
    return this.parts.join('');
  }

  private write(value: string): void {
    const lastBreak = value.lastIndexOf('\n');
    this.column = lastBreak < 0 ? this.column + value.length : value.length - lastBreak - 1;
    this.parts.push(value);
  }

  private isInline(node: WxmlNode): boolean {
    return node.kind === 'element' && this.inlineTags.has(node.name);
  }

  private printChildren(nodes: WxmlNode[], parentIndent: string, parent?: ElementNode): void {
    // 根节点直接使用选区基础缩进，子节点比所属标签多一级。
    const indent = parent ? parentIndent + this.indentUnit : parentIndent;
    // 内联或图文混排时，标签之间的空格可能直接展示给用户。
    if ((parent && this.isInline(parent)) || nodes.some(node => node.kind === 'text')) {
      for (const node of nodes) {
        this.printNode(node, indent);
      }
      return;
    }

    // 块级容器和包含非内联子节点的容器都展开一层，空标签不产生空行。
    const expanded = !!parent && (this.blockTags.has(parent.name) ||
      nodes.some(node => node.kind !== 'space' && !this.isInline(node)));
    let previous: WxmlNode | undefined;
    // 暂存相邻节点间的排版空白，决定是否需要换行后再写出。
    let gap = '';
    for (const node of nodes) {
      if (node.kind === 'space') {
        gap = node.value;
        continue;
      }
      const separate = previous ? !this.isInline(previous) || !this.isInline(node) : expanded;
      // 全文开头的水平空白不属于首个标签，避免首行比同级节点多缩进。
      if (previous || parent || gap.includes('\n')) {
        this.printGap(gap, indent, separate);
      }
      this.printNode(node, indent);
      previous = node;
      gap = '';
    }

    if (!previous) {
      // 只有空白的内容按原文保留，避免改写空白文本节点。
      this.write(gap);
    } else if (parent) {
      this.printGap(gap, parentIndent, expanded);
    } else if (gap.includes('\n')) {
      // 文件结尾已有换行时保留，不在最后一行补缩进。
      this.printGap(gap, '', true);
    }
  }

  private printGap(gap: string, indent: string, required: boolean): void {
    // 必要的层级换行不受 preserveNewlines 影响，额外空行按配置保留。
    const breaks = this.options.preserveNewlines ? (gap.match(/\n/g) || []).length : 0;
    if (required || breaks > 0) {
      this.write(this.eol.repeat(Math.max(1, breaks)) + indent);
    } else if (gap && !gap.includes('\n')) {
      this.write(gap);
    }
  }

  private printNode(node: WxmlNode, indent: string): void {
    if (node.kind !== 'element') {
      this.write(node.value);
      return;
    }

    // 仅转换确实没有内容的配对标签，已有的自闭合标记与组件名无关。
    const selfClosing = node.selfClosing || (!node.children.length && this.selfClosingTags.has(node.name));
    this.printOpeningTag(node, indent, selfClosing);
    if (!selfClosing) {
      if (node.children.length) {
        this.printChildren(node.children, indent, node);
      }
      this.write(`</${node.name}>`);
    }
  }

  private printOpeningTag(node: ElementNode, indent: string, selfClosing: boolean): void {
    const opening = '<' + node.name;
    if (!node.attributes.length) {
      this.write(opening + (selfClosing ? ' />' : '>'));
      return;
    }

    // 关闭排序时直接沿用输入顺序；属性值连同引号整体写出。
    const attributes = this.options.sortAttributes
      ? node.attributes.slice().sort(compareAttributes)
      : node.attributes;
    const parts = attributes.map(attr => attr.value === undefined ? attr.name : attr.name + '=' + attr.value);
    // 无引号的路径值若以斜杠结尾，须与右尖括号隔开，避免被识别为自闭合。
    const lastValue = attributes[attributes.length - 1].value;
    const ending = selfClosing ? ' />' : lastValue?.endsWith('/') ? ' >' : '>';
    const limit = this.options.maxLineLength;
    // 已确定多行的标签无需再拼接一次完整的单行字符串。
    if (parts.length <= this.options.wrapAttributes && !(this.options.preserveNewlines && node.multiline)) {
      const line = opening + ' ' + parts.join(' ') + ending;
      if (limit <= 0 || this.column + line.length <= limit) {
        this.write(line);
        return;
      }
    }

    // 关闭对齐时尽量保留首个属性在原行，超长时只在属性边界断行。
    const separator = this.eol + indent + this.indentUnit;
    const firstLength = this.column + opening.length + 1 + parts[0].length + (parts.length === 1 ? ending.length : 0);
    const first = this.options.alignAttributes || (limit > 0 && firstLength > limit) ? separator : ' ';
    this.write(opening + first + parts.join(separator) + ending);
  }
}
