export function LoginPrompt({ onLogin }: { onLogin: () => void }) {
  return <div className="empty-state">Войдите, чтобы открыть личный раздел.<div className="prompt-action"><button className="primary-button" onClick={onLogin} type="button">Войти</button></div></div>;
}
