export interface RankInfo {
  level: number;
  title: string;
  minXp: number;
  nextXp: number | null;
  color: string;
}

export const RANKS: RankInfo[] = [
  { level: 1, title: '型アノテーション見習い', minXp: 0, nextXp: 150, color: '#38bdf8' },
  { level: 2, title: 'any警察', minXp: 150, nextXp: 350, color: '#22d3ee' },
  { level: 3, title: 'カリー＝ハワード覚醒者', minXp: 350, nextXp: 600, color: '#10b981' },
  { level: 4, title: 'ジェネリクス魔導士', minXp: 600, nextXp: 900, color: '#a855f7' },
  { level: 5, title: '依存型ハッカー', minXp: 900, nextXp: 1250, color: '#f59e0b' },
  { level: 6, title: 'ドミノ帰納法マスター', minXp: 1250, nextXp: 1650, color: '#fb7185' },
  { level: 7, title: 'CIC アーキテクト', minXp: 1650, nextXp: 2100, color: '#facc15' },
  { level: 8, title: 'Q.E.D. 覇王 (Lean の先へ)', minXp: 2100, nextXp: null, color: '#22d3ee' },
];

export interface AchievementDef {
  id: string;
  icon: string;
  title: string;
  desc: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_qed', icon: '⚡', title: 'はじめての Q.E.D.', desc: '最初の定理証明を機械検証でクリア！' },
  { id: 'curry_howard', icon: '🧠', title: '型＝命題に開眼', desc: 'Ch.0 のクイズをクリアした！' },
  { id: 'combo_3', icon: '🔥', title: '3連続コンボ！', desc: 'ミスなしで3連続クリアを達成！' },
  { id: 'dependent_hacker', icon: '🌀', title: '型と値の壁を破壊', desc: '値に応じて型が変わる依存関数を書いた！' },
  { id: 'domino_master', icon: '🔁', title: 'ドミノ帰納法クリア', desc: 'add(n, 0) = n を数学的帰納法で証明！' },
  { id: 'boss_slayer', icon: '👑', title: '交換法則 撃破！', desc: 'BOSS 戦「a + b = b + a」を完全証明！' },
  { id: 'paradox_blocker', icon: '🛡️', title: 'パラドックス阻止', desc: 'Playground でインチキ証明が弾かれるのを確認！' },
  { id: 'completionist', icon: '🏆', title: 'Zero マスター', desc: '全13クエストを完全制覇！' },
];

export interface GameProgress {
  xp: number;
  combo: number;
  maxCombo: number;
  completedQuests: string[];
  completedQuizzes: string[];
  unlockedBadges: string[];
  soundOn: boolean;
}

const STORAGE_KEY = 'zero-theorem-prover-progress-v1';

export const INITIAL_PROGRESS: GameProgress = {
  xp: 0,
  combo: 0,
  maxCombo: 0,
  completedQuests: [],
  completedQuizzes: [],
  unlockedBadges: [],
  soundOn: true,
};

export function loadProgress(): GameProgress {
  if (typeof window === 'undefined') return INITIAL_PROGRESS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<GameProgress>;
    return {
      ...INITIAL_PROGRESS,
      ...parsed,
      completedQuests: Array.isArray(parsed.completedQuests) ? parsed.completedQuests : [],
      completedQuizzes: Array.isArray(parsed.completedQuizzes) ? parsed.completedQuizzes : [],
      unlockedBadges: Array.isArray(parsed.unlockedBadges) ? parsed.unlockedBadges : [],
    };
  } catch {
    return INITIAL_PROGRESS;
  }
}

export function saveProgress(progress: GameProgress): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors
  }
}

export function getRankForXp(xp: number): RankInfo {
  let current = RANKS[0];
  for (const r of RANKS) {
    if (xp >= r.minXp) current = r;
  }
  return current;
}

export function getComboMultiplier(combo: number): number {
  if (combo >= 5) return 2.5;
  if (combo >= 3) return 2.0;
  if (combo >= 2) return 1.5;
  return 1.0;
}
