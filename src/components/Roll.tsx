/** Letters that roll up on hover, like the framebynadeem.ca nav. Screen readers get the plain label. */
export function Roll({ text }: { text: string }) {
  return (
    <span className="roll" aria-label={text}>
      {Array.from(text).map((ch, i) => (
        <span key={i} aria-hidden>
          <span style={{ transitionDelay: `${i * 14}ms` }}>{ch}<span>{ch}</span></span>
        </span>
      ))}
    </span>
  );
}

/** A headline whose words fade in from a blur, one after another. */
export function Reveal({ text, as: Tag = 'h1' }: { text: string; as?: 'h1' | 'h2' }) {
  const words = text.split(' ');
  return (
    <Tag className="reveal" aria-label={text}>
      {words.map((w, i) => (
        <span key={i} aria-hidden className="w" style={{ animationDelay: `${0.08 + i * 0.06}s` }}>{w}{i < words.length - 1 ? '\u00a0' : ''}</span>
      ))}
    </Tag>
  );
}
