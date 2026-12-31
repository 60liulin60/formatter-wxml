import * as vscode from 'vscode';
import { readOptions } from './config';
import { WXMLFormatter } from './formatter';

// 命令、全文和选区统一生成编辑；解析失败时保留原文并显示出错位置。
function formattingEdits(document: vscode.TextDocument, selection?: vscode.Range): vscode.TextEdit[] {
    try {
        const source = document.getText();
        // 选区使用文档偏移定位，编辑范围始终限制在用户选中的内容内。
        const span = selection && {
            start: document.offsetAt(selection.start),
            end: document.offsetAt(selection.end)
        };
        const original = span ? source.slice(span.start, span.end) : source;
        const eol = document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n';
        const settings = vscode.workspace.getConfiguration('wxml-formatter', document.uri);
        const formatter = new WXMLFormatter(readOptions(settings));
        const formatted = formatter.format(source, span, eol);

        // 无变化时不写回，避免产生多余的撤销记录。
        if (formatted === original) {
            return [];
        }
        const range = selection ?? new vscode.Range(document.positionAt(0), document.positionAt(source.length));
        return [vscode.TextEdit.replace(range, formatted)];
    } catch (error) {
        vscode.window.showErrorMessage(`WXML 格式化失败：${error}`);
        return [];
    }
}

export function activate(context: vscode.ExtensionContext) {
    console.log('WXML Formatter extension is now active!');

    // 手动命令需要等待编辑完成，文档版本变化可能导致 VS Code 拒绝应用修改。
    const formatCommand = vscode.commands.registerCommand('wxml-formatter.format', async () => {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
            vscode.window.showErrorMessage('No active editor found');
            return;
        }

        if (editor.document.languageId !== 'wxml') {
            vscode.window.showErrorMessage('This command only works with WXML files');
            return;
        }

        const [edit] = formattingEdits(editor.document);
        if (!edit) {
            return;
        }
        try {
            const applied = await editor.edit(builder => builder.replace(edit.range, edit.newText));
            if (applied) {
                vscode.window.showInformationMessage('WXML file formatted successfully!');
            } else {
                vscode.window.showErrorMessage('VS Code 未能应用 WXML 格式化结果，原文未修改。');
            }
        } catch (error) {
            vscode.window.showErrorMessage(`WXML 格式化失败：${error}`);
        }
    });

    // 两种格式化入口都只处理本地 WXML 文档。
    const selector = { scheme: 'file', language: 'wxml' };
    const documentFormattingProvider = vscode.languages.registerDocumentFormattingEditProvider(
        selector, {
            provideDocumentFormattingEdits(document) {
                return formattingEdits(document);
            }
        }
    );
    const rangeFormattingProvider = vscode.languages.registerDocumentRangeFormattingEditProvider(
        selector, {
            provideDocumentRangeFormattingEdits(document, range) {
                return formattingEdits(document, range);
            }
        }
    );

    context.subscriptions.push(formatCommand, documentFormattingProvider, rangeFormattingProvider);
}

export function deactivate() {
    console.log('WXML Formatter extension is now deactivated!');
}
