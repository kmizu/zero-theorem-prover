import { useState } from 'react';
import { Code2, Sparkles } from 'lucide-react';
import type { CodeAnnotation } from '../data/curriculum.ts';
import { playClick } from '../juice.ts';

interface CodeSpotlightProps {
  filePath: string;
  title: string;
  summary: string;
  code: string;
  annotations: CodeAnnotation[];
}

export function CodeSpotlight({ filePath, title, summary, code, annotations }: CodeSpotlightProps) {
  const [activeNote, setActiveNote] = useState(0);

  return (
    <div className="card" style={{ borderColor: 'rgba(168, 85, 247, 0.35)' }}>
      <div className="card-header">
        <div className="card-title">
          <Code2 size={19} color="#a855f7" />
          <span>{title}</span>
        </div>
        <span className="tag tag-violet" style={{ fontFamily: 'var(--font-mono)' }}>
          {filePath}
        </span>
      </div>

      <p style={{ margin: '0 0 14px', color: '#cbd5e1', fontSize: 14 }}>{summary}</p>

      <pre className="code-block">
        <code>{code}</code>
      </pre>

      <div style={{ marginTop: 14 }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
          {annotations.map((ann, idx) => (
            <button
              key={idx}
              className="btn-secondary"
              style={{
                borderColor: activeNote === idx ? 'var(--cyan)' : undefined,
                background: activeNote === idx ? 'rgba(34, 211, 238, 0.14)' : undefined,
              }}
              onClick={() => {
                playClick();
                setActiveNote(idx);
              }}
            >
              <Sparkles size={13} color={activeNote === idx ? '#22d3ee' : '#94a3b8'} />
              <span>{ann.title}</span>
            </button>
          ))}
        </div>

        {annotations[activeNote] && (
          <div className="callout violet" style={{ margin: 0 }}>
            <div style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: '#d8b4fe', marginBottom: 4 }}>
              注目ポイント: {annotations[activeNote].lines}
            </div>
            <div>{annotations[activeNote].body}</div>
          </div>
        )}
      </div>
    </div>
  );
}
