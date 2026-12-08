/**
 * Zero Standard Prelude
 *
 * なんと、基本のデータ型・算術関数・等式の性質 (subst, sym, trans, cong) は
 * すべて Zero 自身の言語で書かれ、起動時に Zero のカーネル自身によって機械検証されます！
 */
export const ZERO_PRELUDE = `
// 0個のコンストラクタ = 決して作れない型 = 矛盾 (False)
data False {}

// 1個のコンストラクタ = 自明な型 (Unit / True)
data Unit {
  unit : Unit
}

// 真偽値 (Bool)
data Bool {
  true : Bool,
  false : Bool
}

// 自然数 (ペアノの自然数: 0, 1=succ(0), 2=succ(succ(0)), ...)
data Nat {
  zero : Nat,
  succ(prev: Nat) : Nat
}

// 論理積 (A かつ B) = タプル / ペア
data And(A: Type, B: Type) {
  pair(left: A, right: B) : And(A, B)
}

// 論理和 (A または B) = タグ付きユニオン (Either)
data Or(A: Type, B: Type) {
  inl(val: A) : Or(A, B),
  inr(val: B) : Or(A, B)
}

// リスト
data List(A: Type) {
  nil : List(A),
  cons(head: A, tail: List(A)) : List(A)
}

// ---------- 基本関数 ----------

def not(b: Bool) : Bool =
  match b {
    case true => false
    case false => true
  }

def and_bool(a: Bool, b: Bool) : Bool =
  match a {
    case true => b
    case false => false
  }

def or_bool(a: Bool, b: Bool) : Bool =
  match a {
    case true => true
    case false => b
  }

// 足し算: 左の引数 a について帰納的に定義
//   add(0, b)       = b
//   add(succ(k), b) = succ(add(k, b))
def add(a: Nat, b: Nat) : Nat =
  induct a {
    case zero => b
    case succ(k, acc) => succ(acc)
  }

// 掛け算: 左の引数 a について帰納的に定義
def mul(a: Nat, b: Nat) : Nat =
  induct a {
    case zero => 0
    case succ(k, acc) => add(b, acc)
  }

// ---------- 等式 (=) の基本定理（すべて Equal.ind から証明！） ----------

// 代入 (rewrite / transport): x = y ならば、P(x) の証明を P(y) の証明に変換できる！
theorem subst(A: Type, P: A -> Type, x: A, y: A, eq: Equal(A, x, y), px: P(x)) : P(y) =
  Equal.ind(A, x, fn (z: A, _: Equal(A, x, z)) => P(z), px, y, eq)

// 対称律: x = y ならば y = x
theorem sym(A: Type, x: A, y: A, eq: Equal(A, x, y)) : Equal(A, y, x) =
  subst(A, fn (z: A) => Equal(A, z, x), x, y, eq, refl(A, x))

// 推移律: x = y かつ y = z ならば x = z（証明の鎖をつなぐ！）
theorem trans(A: Type, x: A, y: A, z: A, eq1: Equal(A, x, y), eq2: Equal(A, y, z)) : Equal(A, x, z) =
  subst(A, fn (w: A) => Equal(A, x, w), y, z, eq2, eq1)

// 合同性: x = y ならば f(x) = f(y)（両辺に同じ関数を適用しても等しい！）
theorem cong(A: Type, B: Type, f: A -> B, x: A, y: A, eq: Equal(A, x, y)) : Equal(B, f(x), f(y)) =
  subst(A, fn (z: A) => Equal(B, f(x), f(z)), x, y, eq, refl(B, f(x)))
`;
