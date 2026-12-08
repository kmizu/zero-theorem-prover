import {
  EApp,
  EArrow,
  EFn,
  EPi,
  EType,
  EVar,
  natLiteralToExpr,
  type CtorDecl,
  type Expr,
  type MatchCase,
  type ParamDecl,
  type Stmt,
} from './ast.ts';
import { ZeroSyntaxError, tokenize, type Token, type TokenKind } from './lexer.ts';

class Parser {
  private pos = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  private matchKind(kind: TokenKind): Token | null {
    if (this.peek().kind === kind) return this.consume();
    return null;
  }

  private matchWord(word: string): Token | null {
    const t = this.peek();
    if (t.kind === 'IDENT' && t.value === word) return this.consume();
    return null;
  }

  private expectKind(kind: TokenKind, expectedLabel: string): Token {
    const t = this.peek();
    if (t.kind !== kind) {
      throw new ZeroSyntaxError(
        `"${expectedLabel}" が必要ですが、代わりに "${t.value || t.kind}" が来ました`,
        t.span
      );
    }
    return this.consume();
  }

  private expectIdent(label = '名前（識別子）'): Token {
    return this.expectKind('IDENT', label);
  }

  parseProgram(): Stmt[] {
    const stmts: Stmt[] = [];
    while (this.peek().kind !== 'EOF') {
      // 任意のセミコロンを許容
      while (this.matchKind('SEMI')) {
        // skip
      }
      if (this.peek().kind === 'EOF') break;
      stmts.push(this.parseStmt());
      this.matchKind('SEMI');
    }
    return stmts;
  }

  private parseStmt(): Stmt {
    const t = this.peek();
    if (t.kind === 'IDENT') {
      if (t.value === 'data') return this.parseDataStmt();
      if (t.value === 'def') return this.parseDefStmt(false);
      if (t.value === 'theorem') return this.parseDefStmt(true);
      if (t.value === 'axiom') return this.parseAxiomStmt();
      if (t.value === 'check') {
        this.consume();
        return { kind: 'Check', expr: this.parseExpr(), span: t.span };
      }
      if (t.value === 'eval') {
        this.consume();
        return { kind: 'Eval', expr: this.parseExpr(), span: t.span };
      }
    }
    throw new ZeroSyntaxError(
      `文の先頭は theorem / def / data / axiom / check / eval のいずれかにしてください（"${t.value}" は不明です）`,
      t.span
    );
  }

  private parseParamList(): ParamDecl[] {
    const params: ParamDecl[] = [];
    if (!this.matchKind('LPAREN')) return params;
    if (!this.matchKind('RPAREN')) {
      do {
        const nameTok = this.expectIdent('引数名');
        this.expectKind('COLON', ':');
        const type = this.parseExpr();
        params.push({ name: nameTok.value, type, span: nameTok.span });
      } while (this.matchKind('COMMA'));
      this.expectKind('RPAREN', ')');
    }
    return params;
  }

  private parseDataStmt(): Stmt {
    const start = this.consume(); // 'data'
    const name = this.expectIdent('型名').value;
    const params = this.parseParamList();
    this.expectKind('LBRACE', '{');
    const ctors: CtorDecl[] = [];
    while (this.peek().kind !== 'RBRACE' && this.peek().kind !== 'EOF') {
      const ctorNameTok = this.expectIdent('コンストラクタ名');
      const fields = this.parseParamList();
      let returnType: Expr | undefined;
      if (this.matchKind('COLON')) {
        returnType = this.parseExpr();
      }
      ctors.push({ name: ctorNameTok.value, fields, returnType, span: ctorNameTok.span });
      this.matchKind('COMMA') || this.matchKind('SEMI');
    }
    this.expectKind('RBRACE', '}');
    return { kind: 'Data', name, params, ctors, span: start.span };
  }

  private parseDefStmt(isTheorem: boolean): Stmt {
    const start = this.consume(); // 'def' | 'theorem'
    const name = this.expectIdent(isTheorem ? '定理名' : '関数名').value;
    const params = this.parseParamList();
    this.expectKind('COLON', ':');
    const returnType = this.parseExpr();
    this.expectKind('EQ', '=');
    const body = this.parseExpr();
    return { kind: 'Def', isTheorem, name, params, returnType, body, span: start.span };
  }

  private parseAxiomStmt(): Stmt {
    const start = this.consume(); // 'axiom'
    const name = this.expectIdent('公理名').value;
    this.expectKind('COLON', ':');
    const type = this.parseExpr();
    return { kind: 'Axiom', name, type, span: start.span };
  }

  // ---------- 式のパース ----------

  parseExpr(): Expr {
    const t = this.peek();

    // let x (: T)? = val; body
    if (t.kind === 'IDENT' && t.value === 'let') {
      return this.parseLetExpr();
    }

    // fn (x: A, y: B) => body  または  fn (x) => body
    if (t.kind === 'IDENT' && t.value === 'fn') {
      return this.parseFnExpr();
    }

    // forall (x: A, y: B) -> body
    if (t.kind === 'IDENT' && t.value === 'forall') {
      return this.parseForallExpr();
    }

    // induct / match target (returning (x => P))? { case ... }
    if (t.kind === 'IDENT' && (t.value === 'induct' || t.value === 'match')) {
      return this.parseMatchExpr();
    }

    // 依存関数型 (x: A, y: B) -> Ret  か、通常の式 (A -> B) かを先読み判定
    if (t.kind === 'LPAREN' && this.looksLikeTypedBinderListFollowedBy('ARROW')) {
      return this.parsePiBinderList();
    }

    // 省略記法: (x: A) => body または (x) => body
    if (t.kind === 'LPAREN' && this.looksLikeFnParamsFollowedByFatArrow()) {
      return this.parseFnParamsWithoutKeyword();
    }

    // 1引数の省略アロー関数: x => body
    if (t.kind === 'IDENT' && this.peek(1).kind === 'FAT_ARROW') {
      const paramTok = this.consume();
      this.consume(); // =>
      const body = this.parseExpr();
      return EFn(paramTok.value, null, body, paramTok.span);
    }

    // 非依存の関数型 A -> B (右結合)
    const left = this.parseAppExpr();
    if (this.matchKind('ARROW')) {
      const right = this.parseExpr();
      return EArrow(left, right, left.span);
    }
    return left;
  }

  private parseLetExpr(): Expr {
    const start = this.consume(); // 'let'
    const name = this.expectIdent('変数名').value;
    let type: Expr | null = null;
    if (this.matchKind('COLON')) {
      type = this.parseExpr();
    }
    this.expectKind('EQ', '=');
    const value = this.parseExpr();
    this.expectKind('SEMI', ';');
    const body = this.parseExpr();
    return { kind: 'Let', name, type, value, body, span: start.span };
  }

  private parseFnExpr(): Expr {
    const start = this.consume(); // 'fn'
    const params: Array<{ name: string; type: Expr | null; span: Token['span'] }> = [];
    if (this.matchKind('LPAREN')) {
      if (!this.matchKind('RPAREN')) {
        do {
          const p = this.expectIdent('仮引数名');
          let pt: Expr | null = null;
          if (this.matchKind('COLON')) {
            pt = this.parseExpr();
          }
          params.push({ name: p.value, type: pt, span: p.span });
        } while (this.matchKind('COMMA'));
        this.expectKind('RPAREN', ')');
      }
    } else {
      const p = this.expectIdent('仮引数名');
      params.push({ name: p.value, type: null, span: p.span });
    }
    this.expectKind('FAT_ARROW', '=>');
    let body = this.parseExpr();
    for (let i = params.length - 1; i >= 0; i--) {
      body = EFn(params[i].name, params[i].type, body, i === 0 ? start.span : params[i].span);
    }
    return body;
  }

  private parseFnParamsWithoutKeyword(): Expr {
    const start = this.expectKind('LPAREN', '(');
    const params: Array<{ name: string; type: Expr | null; span: Token['span'] }> = [];
    do {
      const p = this.expectIdent('仮引数名');
      let pt: Expr | null = null;
      if (this.matchKind('COLON')) {
        pt = this.parseExpr();
      }
      params.push({ name: p.value, type: pt, span: p.span });
    } while (this.matchKind('COMMA'));
    this.expectKind('RPAREN', ')');
    this.expectKind('FAT_ARROW', '=>');
    let body = this.parseExpr();
    for (let i = params.length - 1; i >= 0; i--) {
      body = EFn(params[i].name, params[i].type, body, i === 0 ? start.span : params[i].span);
    }
    return body;
  }

  private parseForallExpr(): Expr {
    const start = this.consume(); // 'forall'
    const params = this.parseParamList();
    if (params.length === 0) {
      throw new ZeroSyntaxError('forall の後ろには (x: A) のように引数を書いてください', start.span);
    }
    this.expectKind('ARROW', '->');
    let body = this.parseExpr();
    for (let i = params.length - 1; i >= 0; i--) {
      body = EPi(params[i].name, params[i].type, body, params[i].span);
    }
    return body;
  }

  private parsePiBinderList(): Expr {
    const params = this.parseParamList();
    this.expectKind('ARROW', '->');
    let ret = this.parseExpr();
    for (let i = params.length - 1; i >= 0; i--) {
      ret = EPi(params[i].name, params[i].type, ret, params[i].span);
    }
    return ret;
  }

  private parseMatchExpr(): Expr {
    const start = this.consume(); // 'induct' | 'match'
    const target = this.parseAppExpr();

    let motiveParam: string | undefined;
    let motiveBody: Expr | undefined;
    if (this.matchWord('returning')) {
      const hasParen = !!this.matchKind('LPAREN');
      motiveParam = this.expectIdent('動機変数名').value;
      this.expectKind('FAT_ARROW', '=>');
      motiveBody = this.parseExpr();
      if (hasParen) this.expectKind('RPAREN', ')');
    }

    this.expectKind('LBRACE', '{');
    const cases: MatchCase[] = [];
    while (this.peek().kind !== 'RBRACE' && this.peek().kind !== 'EOF') {
      const caseTok = this.matchWord('case');
      const ctorTok = this.expectIdent('コンストラクタ名');
      const binders: string[] = [];
      if (this.matchKind('LPAREN')) {
        if (!this.matchKind('RPAREN')) {
          do {
            binders.push(this.expectIdent('パターン変数名').value);
          } while (this.matchKind('COMMA'));
          this.expectKind('RPAREN', ')');
        }
      }
      this.expectKind('FAT_ARROW', '=>');
      const body = this.parseExpr();
      cases.push({
        ctorName: ctorTok.value,
        binders,
        body,
        span: caseTok?.span ?? ctorTok.span,
      });
      this.matchKind('COMMA') || this.matchKind('SEMI');
    }
    this.expectKind('RBRACE', '}');

    return {
      kind: 'Match',
      target,
      motiveParam,
      motiveBody,
      cases,
      span: start.span,
    };
  }

  private parseAppExpr(): Expr {
    let expr = this.parseAtomExpr();
    while (this.peek().kind === 'LPAREN') {
      this.consume(); // '('
      const args: Expr[] = [];
      if (!this.matchKind('RPAREN')) {
        do {
          args.push(this.parseExpr());
        } while (this.matchKind('COMMA'));
        this.expectKind('RPAREN', ')');
      }
      if (args.length === 0) {
        throw new ZeroSyntaxError('関数呼び出しの引数 () が空です', expr.span ?? { line: 1, col: 1 });
      }
      expr = EApp(expr, ...args);
    }
    return expr;
  }

  private parseAtomExpr(): Expr {
    const t = this.peek();

    if (t.kind === 'HOLE') {
      this.consume();
      return { kind: 'Hole', name: t.value, span: t.span };
    }

    if (t.kind === 'NUMBER') {
      this.consume();
      const num = Number.parseInt(t.value, 10);
      if (num > 200) {
        throw new ZeroSyntaxError(
          `自然数リテラル ${num} は大きすぎます（ペアノ数なので 200 以下にしてください）`,
          t.span
        );
      }
      return natLiteralToExpr(num, t.span);
    }

    if (t.kind === 'IDENT') {
      this.consume();
      if (t.value === 'Type') {
        if (this.peek().kind === 'NUMBER') {
          const lvl = Number.parseInt(this.consume().value, 10);
          return EType(lvl, t.span);
        }
        return EType(0, t.span);
      }
      return EVar(t.value, t.span);
    }

    if (t.kind === 'LPAREN') {
      this.consume();
      const inner = this.parseExpr();
      this.expectKind('RPAREN', ')');
      return inner;
    }

    throw new ZeroSyntaxError(
      `式が期待される場所に "${t.value || t.kind}" が来ました`,
      t.span
    );
  }

  /** `(x: A, y: B) -> ...` の形かどうかを安全に先読み判定 */
  private looksLikeTypedBinderListFollowedBy(afterKind: TokenKind): boolean {
    if (this.peek(0).kind !== 'LPAREN') return false;
    if (this.peek(1).kind !== 'IDENT' || this.peek(2).kind !== 'COLON') return false;
    const closeIdx = this.findMatchingRParen(0);
    if (closeIdx < 0) return false;
    return this.peek(closeIdx + 1).kind === afterKind;
  }

  /** `(x: A) => ...` や `(x, y) => ...` の形かどうかを先読み判定 */
  private looksLikeFnParamsFollowedByFatArrow(): boolean {
    if (this.peek(0).kind !== 'LPAREN') return false;
    const closeIdx = this.findMatchingRParen(0);
    if (closeIdx < 0) return false;
    return this.peek(closeIdx + 1).kind === 'FAT_ARROW';
  }

  private findMatchingRParen(startOffset: number): number {
    let depth = 0;
    let i = startOffset;
    while (this.pos + i < this.tokens.length) {
      const k = this.peek(i).kind;
      if (k === 'LPAREN') depth++;
      else if (k === 'RPAREN') {
        depth--;
        if (depth === 0) return i;
      } else if (k === 'EOF') {
        return -1;
      }
      i++;
    }
    return -1;
  }
}

export function parseProgram(source: string): Stmt[] {
  return new Parser(tokenize(source)).parseProgram();
}

export function parseExpr(source: string): Expr {
  const parser = new Parser(tokenize(source));
  const expr = parser.parseExpr();
  return expr;
}
