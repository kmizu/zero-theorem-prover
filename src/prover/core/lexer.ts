import type { Span } from './ast.ts';

export type TokenKind =
  | 'IDENT'
  | 'NUMBER'
  | 'HOLE'
  | 'LPAREN'
  | 'RPAREN'
  | 'LBRACE'
  | 'RBRACE'
  | 'COLON'
  | 'COMMA'
  | 'SEMI'
  | 'ARROW' // ->
  | 'FAT_ARROW' // =>
  | 'EQ' // =
  | 'EOF';

export interface Token {
  kind: TokenKind;
  value: string;
  span: Span;
}

export class ZeroSyntaxError extends Error {
  span: Span;
  constructor(message: string, span: Span) {
    super(`構文エラー (${span.line}行目 ${span.col}文字目): ${message}`);
    this.name = 'ZeroSyntaxError';
    this.span = span;
  }
}

const isIdentStart = (ch: string) => /[A-Za-z_]/.test(ch);
const isIdentPart = (ch: string) => /[A-Za-z0-9_'.]/.test(ch);
const isDigit = (ch: string) => /[0-9]/.test(ch);

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = () => {
    const ch = source[i++];
    if (ch === '\n') {
      line++;
      col = 1;
    } else {
      col++;
    }
    return ch;
  };

  while (i < source.length) {
    const ch = source[i];

    // 空白スキップ
    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      advance();
      continue;
    }

    // 行コメント: // ...
    if (ch === '/' && source[i + 1] === '/') {
      while (i < source.length && source[i] !== '\n') advance();
      continue;
    }

    // ブロックコメント: /* ... */
    if (ch === '/' && source[i + 1] === '*') {
      const startSpan = { line, col };
      advance();
      advance();
      let closed = false;
      while (i < source.length) {
        if (source[i] === '*' && source[i + 1] === '/') {
          advance();
          advance();
          closed = true;
          break;
        }
        advance();
      }
      if (!closed) {
        throw new ZeroSyntaxError('ブロックコメント /* ... */ が閉じられていません', startSpan);
      }
      continue;
    }

    const span: Span = { line, col };

    // 2文字演算子
    if (ch === '-' && source[i + 1] === '>') {
      advance();
      advance();
      tokens.push({ kind: 'ARROW', value: '->', span });
      continue;
    }
    if (ch === '=' && source[i + 1] === '>') {
      advance();
      advance();
      tokens.push({ kind: 'FAT_ARROW', value: '=>', span });
      continue;
    }

    // 1文字記号
    const singleMap: Record<string, TokenKind> = {
      '(': 'LPAREN',
      ')': 'RPAREN',
      '{': 'LBRACE',
      '}': 'RBRACE',
      ':': 'COLON',
      ',': 'COMMA',
      ';': 'SEMI',
      '=': 'EQ',
    };
    if (ch in singleMap) {
      advance();
      tokens.push({ kind: singleMap[ch], value: ch, span });
      continue;
    }

    // ホール: ? または ?goal_name
    if (ch === '?') {
      advance();
      let name = '';
      while (i < source.length && /[A-Za-z0-9_]/.test(source[i])) {
        name += advance();
      }
      tokens.push({ kind: 'HOLE', value: name, span });
      continue;
    }

    // 自然数リテラル: 0, 1, 2, ...
    if (isDigit(ch)) {
      let num = '';
      while (i < source.length && isDigit(source[i])) {
        num += advance();
      }
      tokens.push({ kind: 'NUMBER', value: num, span });
      continue;
    }

    // 識別子（Nat.ind のようなドット付きも1トークンとして扱う）
    if (isIdentStart(ch)) {
      let ident = '';
      while (i < source.length && isIdentPart(source[i])) {
        // 末尾の孤立ドットは含めない
        if (source[i] === '.' && !isIdentStart(source[i + 1] ?? '')) break;
        ident += advance();
      }
      tokens.push({ kind: 'IDENT', value: ident, span });
      continue;
    }

    throw new ZeroSyntaxError(`認識できない文字 "${ch}" があります`, span);
  }

  tokens.push({ kind: 'EOF', value: '', span: { line, col } });
  return tokens;
}
