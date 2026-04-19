export function SeedGrid({ words, hidden }: { words: string[]; hidden?: boolean }) {
  return (
    <div className={`seed-grid ${hidden ? 'seed-hidden' : ''}`}>
      {words.map((w, i) => (
        <div className="seed-word" key={i}>
          <span className="seed-num">{i + 1}.</span>
          <span className="seed-text">{hidden ? '••••' : w}</span>
        </div>
      ))}
    </div>
  );
}
