# WXML Formatter

WXML Formatter 是一款用于微信小程序的 VS Code 扩展，提供 WXML 语法高亮、全文格式化和选区格式化。它按标签层级调整缩进，在属性边界换行，并保留 `{{ }}` 表达式、属性值中的空格和 WXS 脚本内容。

## 快速使用

1. 在 VS Code 扩展视图中搜索 **WXML Formatter** 并安装。如果已有 `.vsix` 文件，也可以在扩展视图的「…」菜单中选择「从 VSIX 安装」。
2. 打开本地 `.wxml` 文件，确认右下角的语言模式为 **WXML**。
3. 右键选择「格式化文档」或「格式化选定内容」。如果安装了多个格式化扩展，可通过「使用…格式化文档」选择 **WXML Formatter**。

| 操作 | Windows / Linux | macOS |
| --- | --- | --- |
| 格式化文档 | `Shift + Alt + F` | `Shift + Option + F` |
| 格式化选定内容 | `Ctrl + K` 后按 `Ctrl + F` | `Cmd + K` 后按 `Cmd + F` |

命令面板中的 `Format WXML` 会处理整个文件。只想改动局部时，请选中一个完整标签及其内容，或多个连续的同级标签，再执行「格式化选定内容」。

## 格式化示例

下面的输入来自 [simple.wxml](test/examples/simple.wxml)。外层 `view` 的子元素各占一行，内层 `view` 有 4 个属性，超过默认阈值 3，因此每个属性单独占一行。

**输入**

```xml
<view class="container"><text wx:if="{{show}}">Hello World</text><button bind:tap="onTap" class="btn">Click Me</button><view wx:for="{{list}}" wx:key="id" wx:for-item="item" wx:for-index="index"><text>{{item.name}}</text></view></view>
```

**[默认设置下的预期输出](test/expected/simple.wxml)**

```xml
<view class="container">
  <text wx:if="{{show}}">Hello World</text>
  <button bind:tap="onTap" class="btn">Click Me</button>
  <view
    wx:for="{{list}}"
    wx:key="id"
    wx:for-item="item"
    wx:for-index="index">
    <text>{{item.name}}</text>
  </view>
</view>
```

更多示例可查看[条件渲染](test/expected/conditional.wxml)、[事件绑定](test/expected/events.wxml)、[嵌套循环](test/expected/loop.wxml)和[复杂表达式](test/expected/expressions.wxml)。

## 格式化规则

- 扩展按完整标签名识别 `scroll-view`、`swiper-item` 和自定义组件，保留 `disabled`、`wx:else` 等**无值属性**和已有的自闭合标记。
- 只有列入 `selfClosingTags` 且没有子节点的配对标签才会**转为自闭合标签**。例如 `<image src="{{url}}"></image>` 会变为 `<image src="{{url}}" />`。标签内有文本、空白或注释时保留结束标签。
- 格式化会保留属性值的引号、连续空格和表达式中的比较符。**注释、CDATA 和成对的 WXS 脚本块**按原文输出。文字与标签混排时保留它们之间的空白。
- 新增换行沿用文档的 **LF 或 CRLF**。格式化选区时，新行会沿用选区首行已有的基础缩进。

## 设置

在 VS Code 设置中搜索 `wxml-formatter`。也可以在工作区设置中使用完整键名。例如，以下设置将缩进改为 4 个空格，并让超过 2 个属性的标签换行。

```json
{
  "wxml-formatter.indentSize": 4,
  "wxml-formatter.wrapAttributes": 2
}
```

下表省略了 `wxml-formatter.` 前缀。默认值取自[格式化器源码](src/config.ts)，标签列表按完整名称匹配。

| 设置项 | 核心默认值 | 作用 |
| --- | --- | --- |
| `indentSize` | `2` | 每层缩进的空格数。 |
| `maxLineLength` | `120` | 开始标签超过当前行的长度限制时，在属性边界换行。设为 `0` 可关闭长度判断。 |
| `preserveNewlines` | `true` | 保留标签间已有的换行和属性的多行布局。关闭后仍按层级和属性规则换行。 |
| `wrapAttributes` | `3` | 属性数量超过此值时换行，无值属性也计入数量。 |
| `alignAttributes` | `true` | 多行排版时所有属性统一缩进一级。关闭后，首个属性在行宽允许时跟随标签名。 |
| `sortAttributes` | `false` | 默认保留原顺序。开启后按优先级排序，同一优先级按属性名排序。 |
| `selfClosingTags` | `image`、`input`、`icon` | 允许将空的配对标签转换为自闭合标签。 |
| `inlineTags` | `text`、`icon` | 相邻内联标签之间不强制插入换行。 |
| `blockTags` | `view`、`scroll-view`、`swiper` 等 | 即使只含内联子标签，也会在容器的开始标签后和结束标签前换行。 |

`maxLineLength` 只决定是否拆分开始标签。单个长属性值、正文和表达式会整体保留，因此某些行仍可能超过设置的长度。

## 为什么选区没有变化？

- 如果选区只包含半个标签、某个属性或一段脚本，扩展会保留原文。请将选区扩大到完整的同级节点。
- 选区格式化会先解析整个文档。如果出现标签不匹配、引号或表达式未闭合等错误，请先修复提示中对应行列的问题。解析失败时不会写回文件。
- 如果结果与原文相同，扩展会跳过编辑操作，避免产生多余的撤销记录。

## 本地开发与测试

在项目根目录安装依赖并运行 Vitest。

```bash
npm ci
npm test
```

[Vitest 用例](test/formatter.spec.mjs) 直接导入 [src/formatter.ts](src/formatter.ts)，无需预先编译或启动 VS Code。每个 [WXML 示例](test/examples/) 都有三项检查。

1. 将输出与 [test/expected/](test/expected/) 中手写的**预期结果**逐字比较。
2. 还原示例允许的排版和空标签变化后，与输入比较，检查标签、属性、表达式、注释和正文的**完整性**。
3. 对首次输出再格式化一次，验证**幂等性**。两次结果必须完全一致。

新增示例时，在 `test/examples/` 放入单行输入，在 `test/expected/` 添加同名预期文件。现有的 `perfect-example.wxml` 与 `new-rules.wxml` 输入相同，共用一份预期输出。

| 命令 | 用途 |
| --- | --- |
| `npm test -- --reporter=verbose` | 查看每个示例和边界用例的测试结果。 |
| `npm run compile` | 编译扩展。编译完成后，在 VS Code 中按 `F5` 打开扩展开发主机，手动检查全文和选区格式化。 |
| `npm run watch` | 监听 TypeScript 文件变化并重新编译。 |
| `npm run test:legacy` | 运行旧版 Node.js 脚本。它使用独立的格式化器实现，当前源码的回归测试请使用 `npm test`。 |

## 反馈与许可

提交 [Issue](https://github.com/60liulin60/formatter-wxml/issues) 时，请附上脱敏后的最小 WXML 示例、相关设置、实际输出和预期输出。

[更新记录](CHANGELOG.md) · [MIT 许可证](LICENSE)
