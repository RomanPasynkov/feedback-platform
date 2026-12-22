import { Icon } from "./Icon";

interface VoteControlsProps {
  score: number;
  currentVote: -1 | 0 | 1;
  busy: boolean;
  onVote: (value: -1 | 1) => void;
  isComment?: boolean;
}

export function VoteControls({ score, currentVote, busy, onVote, isComment = false }: VoteControlsProps) {
  const suffix = isComment ? " комментарий" : "";
  return <div className="vote-panel" role="group" aria-label={`Рейтинг: ${score}`} data-vote={currentVote}>
    <button aria-label={`Поддержать${suffix}`} aria-pressed={currentVote === 1}
      className={currentVote === 1 ? "vote-button active" : "vote-button"}
      disabled={busy} onClick={() => onVote(1)} type="button"><Icon name="chevron-up" size={18} /></button>
    <strong>{score}</strong>
    <button aria-label={`Не поддерживать${suffix}`} aria-pressed={currentVote === -1}
      className={currentVote === -1 ? "vote-button active" : "vote-button"}
      disabled={busy} onClick={() => onVote(-1)} type="button"><Icon name="chevron-down" size={18} /></button>
  </div>;
}
