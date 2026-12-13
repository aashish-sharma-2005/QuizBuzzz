import { Check } from 'lucide-react';
import { LETTERS } from '../../utils/format';

/**
 * mode "pick":   student chooses (selected highlights)
 * mode "locked": answer submitted, tiles disabled
 * mode "reveal": correct answer highlighted, others dimmed, optional per-option counts
 */
export default function OptionGrid({ options, mode = 'pick', selected = null, correct = null, counts = null, onPick }) {
  const total = counts ? counts.reduce((a, b) => a + b, 0) || 1 : 1;
  return (
    <div className={`opt-grid ${options.length > 4 ? 'cols-1' : ''}`}>
      {options.map((text, i) => {
        const isRight = mode === 'reveal' && i === correct;
        const cls = ['opt', selected === i && mode !== 'reveal' ? 'picked' : '', mode === 'reveal' ? (isRight ? 'right' : 'dim') : '', selected !== null && selected !== i && mode === 'locked' ? 'dim' : ''].join(' ');
        return (
          <button key={i} data-i={i} className={cls} disabled={mode !== 'pick'} onClick={() => onPick?.(i)} aria-pressed={selected === i}>
            <span className="k">{LETTERS[i]}</span>
            <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{text}</span>
            {isRight && !counts && <span className="mark"><Check size={20} strokeWidth={3} /></span>}
            {counts && <span className="count">{counts[i]}</span>}
            {counts && <span className="bar" style={{ width: `${(counts[i] / total) * 100}%` }} />}
            {isRight && counts && <span className="mark"><Check size={20} strokeWidth={3} /></span>}
          </button>
        );
      })}
    </div>
  );
}
