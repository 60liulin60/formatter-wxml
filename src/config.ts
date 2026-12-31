import type { WorkspaceConfiguration } from 'vscode';

// 统一插件与独立格式化器的默认值，标签列表按完整名称匹配。
export const defaultOptions = {
  indentSize: 2,
  maxLineLength: 120,
  preserveNewlines: true,
  wrapAttributes: 3,
  alignAttributes: true,
  sortAttributes: false,
  selfClosingTags: ['image', 'input', 'icon'],
  inlineTags: ['text', 'icon'],
  blockTags: [
    'view', 'scroll-view', 'swiper', 'swiper-item', 'movable-area', 'movable-view',
    'cover-view', 'cover-image', 'page-container', 'share-element',
    'form', 'picker', 'picker-view', 'slider', 'switch', 'textarea',
    'navigator', 'functional-page-navigator', 'live-player', 'live-pusher',
    'map', 'canvas', 'web-view', 'ad', 'official-account', 'open-data',
    'rich-text', 'progress', 'button', 'checkbox', 'radio', 'label'
  ]
};

export type FormatOptions = typeof defaultOptions;

// 在一次格式化开始时读取各项设置，避免解析每个标签时再访问编辑器。
export function readOptions(settings: WorkspaceConfiguration): FormatOptions {
  return {
    indentSize: settings.get('indentSize', defaultOptions.indentSize),
    maxLineLength: settings.get('maxLineLength', defaultOptions.maxLineLength),
    preserveNewlines: settings.get('preserveNewlines', defaultOptions.preserveNewlines),
    wrapAttributes: settings.get('wrapAttributes', defaultOptions.wrapAttributes),
    alignAttributes: settings.get('alignAttributes', defaultOptions.alignAttributes),
    sortAttributes: settings.get('sortAttributes', defaultOptions.sortAttributes),
    selfClosingTags: settings.get('selfClosingTags', defaultOptions.selfClosingTags),
    inlineTags: settings.get('inlineTags', defaultOptions.inlineTags),
    blockTags: settings.get('blockTags', defaultOptions.blockTags)
  };
}
