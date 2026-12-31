// 偏移量采用左闭右开区间，与 VS Code 的 offsetAt 保持一致。
export interface Span {
  start: number;
  end: number;
}

// 保留值的原始引号和内部空白，未赋值的属性只记录名称。
export interface Attribute {
  name: string;
  value?: string;
}

export interface ElementNode extends Span {
  kind: 'element';
  name: string;
  attributes: Attribute[];
  multiline: boolean;
  selfClosing: boolean;
  children: WxmlNode[];
}

// 区分排版空白、有效文本和不可改写的注释或脚本。
export type WxmlNode = ElementNode | (Span & {
  kind: 'space' | 'text' | 'raw';
  value: string;
});

// 只识别 WXML 结构，不执行表达式，也不在原文中插入占位符。
export class WxmlParser {
  private index = 0;

  constructor(private readonly source: string) {}

  public parse(): WxmlNode[] {
    const roots: WxmlNode[] = [];
    // 仅未闭合的标签入栈，结束标签必须对应当前父节点。
    const stack: ElementNode[] = [];
    while (this.index < this.source.length) {
      const parent = stack[stack.length - 1];
      const children = parent ? parent.children : roots;
      const start = this.index;

      if (this.at('</')) {
        this.index += 2;
        const name = this.readName();
        this.skipSpace();
        if (!parent || parent.name !== name || !this.at('>')) {
          this.fail('结束标签与开始标签不匹配', start);
        }
        parent.end = ++this.index;
        stack.pop();
      } else if (this.at('<!--')) {
        children.push(this.readRaw('-->', start + 4));
      } else if (this.at('<![CDATA[')) {
        children.push(this.readRaw(']]>', start + 9));
      } else if (this.at('<?')) {
        children.push(this.readRaw('?>', start + 2));
      } else if (this.at('<') && start + 1 < this.source.length && /[\w:.-]/.test(this.source[start + 1])) {
        const tag = this.readTag();
        if (tag.name === 'wxs' && !tag.selfClosing) {
          // 脚本中的比较运算、字符串和注释都不按 WXML 解析。
          const closing = /<\/wxs\s*>/g;
          closing.lastIndex = this.index;
          if (!closing.test(this.source)) {
            this.fail('WXS 脚本缺少结束标签', start);
          }
          this.index = closing.lastIndex;
          children.push({ kind: 'raw', start, end: this.index, value: this.source.slice(start, this.index) });
        } else {
          children.push(tag);
          if (!tag.selfClosing) {
            stack.push(tag);
          }
        }
      } else {
        // 表达式内部的尖括号不构成标签边界。
        do {
          if (this.at('{{')) {
            this.skipExpression();
          } else {
            this.index++;
          }
        } while (this.index < this.source.length && !this.at('<'));
        const value = this.source.slice(start, this.index);
        const kind = /^[ \t\r\n]+$/.test(value) ? 'space' : 'text';
        children.push({ kind, start, end: this.index, value });
      }
    }

    if (stack.length) {
      this.fail('标签缺少结束标签', stack[stack.length - 1].start);
    }
    return roots;
  }

  private readTag(): ElementNode {
    const start = this.index++;
    const name = this.readName();
    const attributes: Attribute[] = [];
    // 只记录属性之间的换行，字符串内部换行属于属性值。
    let multiline = false;
    while (this.index < this.source.length) {
      const gap = this.index;
      this.skipSpace();
      if (this.at('/>') || this.at('>')) {
        const selfClosing = this.at('/>');
        this.index += selfClosing ? 2 : 1;
        return { kind: 'element', start, end: this.index, name, attributes, multiline, selfClosing, children: [] };
      }
      if (gap === this.index) {
        this.fail('属性之间缺少空白');
      }
      multiline = multiline || this.source.slice(gap, this.index).includes('\n');

      const attribute: Attribute = { name: this.readName() };
      // 无值属性也参与换行和排序，不能把下一个属性当成它的值。
      const nameEnd = this.index;
      this.skipSpace();
      if (this.at('=')) {
        this.index++;
        this.skipSpace();
        attribute.value = this.readValue();
      } else {
        this.index = nameEnd;
      }
      attributes.push(attribute);
    }
    this.fail('开始标签未闭合', start);
  }

  private readName(): string {
    const start = this.index;
    while (this.index < this.source.length && !/[\s"'<>\/=]/.test(this.source[this.index])) {
      this.index++;
    }
    if (start === this.index) {
      this.fail('缺少标签名或属性名');
    }
    return this.source.slice(start, this.index);
  }

  private readValue(): string {
    const start = this.index;
    if (this.at('"') || this.at("'")) {
      this.skipString(true);
    } else {
      // 无引号值也可能是含空格、比较符的完整表达式。
      while (this.index < this.source.length && !/[\s<>]/.test(this.source[this.index]) && !this.at('/>')) {
        if (this.at('{{')) {
          this.skipExpression();
        } else {
          this.index++;
        }
      }
    }
    if (this.index === start) {
      this.fail('缺少属性值');
    }
    return this.source.slice(start, this.index);
  }

  private skipExpression(): void {
    const start = this.index;
    this.index += 2;
    // 外层双花括号只在对象字面量全部闭合后才能结束。
    let depth = 0;
    while (this.index < this.source.length) {
      const char = this.source[this.index];
      if (char === '"' || char === "'" || char === '`') {
        this.skipString(false);
      } else if (depth === 0 && this.at('}}')) {
        this.index += 2;
        return;
      } else {
        if (char === '{') {
          depth++;
        } else if (char === '}') {
          if (depth === 0) {
            this.fail('表达式中的右花括号没有匹配的左花括号');
          }
          depth--;
        }
        this.index++;
      }
    }
    this.fail('双花括号表达式未闭合', start);
  }

  private skipString(inAttribute: boolean): void {
    const start = this.index;
    const quote = this.source[this.index++];
    while (this.index < this.source.length) {
      if (this.at(quote)) {
        this.index++;
        return;
      }
      if (inAttribute && this.at('{{')) {
        this.skipExpression();
      } else {
        // 跳过转义字符，避免字符串中的引号提前结束扫描。
        this.index += this.at('\\') ? 2 : 1;
      }
    }
    this.fail('字符串引号未闭合', start);
  }

  private readRaw(delimiter: string, from: number): WxmlNode {
    const start = this.index;
    const end = this.source.indexOf(delimiter, from);
    if (end < 0) {
      this.fail('注释或声明未闭合', start);
    }
    this.index = end + delimiter.length;
    return { kind: 'raw', start, end: this.index, value: this.source.slice(start, this.index) };
  }

  private at(value: string): boolean {
    return this.source.startsWith(value, this.index);
  }

  private skipSpace(): void {
    while (this.index < this.source.length && /\s/.test(this.source[this.index])) {
      this.index++;
    }
  }

  // 仅在失败时计算行列号，不把文件内容带进错误提示。
  private fail(message: string, offset = this.index): never {
    const lines = this.source.slice(0, offset).split('\n');
    throw new Error(`${message}（第 ${lines.length} 行，第 ${lines[lines.length - 1].length + 1} 列）`);
  }
}
