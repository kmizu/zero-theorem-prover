import { useState } from 'react';
import { CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import type { QuizDef } from '../data/curriculum.ts';
import { playCorrect, playError } from '../juice.ts';

interface QuickQuizCardProps {
  quiz: QuizDef;
  isCleared: boolean;
  combo: number;
  onPass: (quizId: string, xp: number) => void;
  onMistake: () => void;
}

export function QuickQuizCard({ quiz, isCleared, combo, onPass, onMistake }: QuickQuizCardProps) {
  const [selected, setSelected] = useState<number | null>(isCleared ? quiz.correctIndex : null);
  const [wrongAttempts, setWrongAttempts] = useState<number[]>([]);

  const handleChoose = (idx: number) => {
    if (selected === quiz.correctIndex) return;
    if (idx === quiz.correctIndex) {
      setSelected(idx);
      playCorrect(combo + 1);
      if (!isCleared) {
        onPass(quiz.id, quiz.xp);
      }
    } else {
      playError();
      if (!wrongAttempts.includes(idx)) {
        setWrongAttempts((prev) => [...prev, idx]);
      }
      onMistake();
    }
  };

  const solved = selected === quiz.correctIndex || isCleared;

  return (
    <div className="card" style={{ borderColor: solved ? 'rgba(16, 185, 129, 0.5)' : 'rgba(34, 211, 238, 0.25)' }}>
      <div className="card-header">
        <div className="card-title" style={{ fontSize: 16 }}>
          <HelpCircle size={18} color="#22d3ee" />
          <span>サクッと確認クイズ</span>
        </div>
        {solved ? (
          <span className="tag tag-emerald">✅ クリア済み (+{quiz.xp} XP)</span>
        ) : (
          <span className="tag tag-amber">⚡ +{quiz.xp} XP</span>
        )}
      </div>

      <p style={{ margin: '0 0 8px', fontWeight: 700, fontSize: 15 }}>{quiz.question}</p>

      <div className="quiz-options">
        {quiz.options.map((opt, idx) => {
          const isCorrectChoice = solved && idx === quiz.correctIndex;
          const isWrongChoice = wrongAttempts.includes(idx);
          return (
            <button
              key={idx}
              className={`quiz-option ${isCorrectChoice ? 'correct' : ''} ${isWrongChoice ? 'wrong' : ''}`}
              onClick={() => handleChoose(idx)}
              disabled={solved}
            >
              {isCorrectChoice ? (
                <CheckCircle2 size={18} color="#10b981" style={{ flexShrink: 0 }} />
              ) : isWrongChoice ? (
                <XCircle size={18} color="#fb7185" style={{ flexShrink: 0 }} />
              ) : (
                <span
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 6,
                    background: 'rgba(255,255,255,0.07)',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 12,
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  {String.fromCharCode(65 + idx)}
                </span>
              )}
              <span>{opt}</span>
            </button>
          );
        })}
      </div>

      {solved && (
        <div className="callout emerald" style={{ marginTop: 14, marginBottom: 0 }}>
          <strong>💡 解説: </strong>
          {quiz.explanation}
        </div>
      )}
    </div>
  );
}
