import type { ReactNode } from 'react';

/** Minimal markdown: **bold**, paragraphs and line breaks. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split('\n\n').map((para, i) => (
        <p key={i}>
          {para.split('\n').map((line, j) => {
            const parts: ReactNode[] = line.split('**').map((s, k) => (k % 2 ? <b key={k}>{s}</b> : s));
            return <span key={j}>{j > 0 && <br />}{parts}</span>;
          })}
        </p>
      ))}
    </>
  );
}
