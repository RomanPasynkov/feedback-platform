import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { getPostModeration, savePostModeration } from "../api";
import type { ModerationWordRule, PostModerationSettings } from "../types";
import { AppSelect } from "./AppSelect";
import { Icon } from "./Icon";

type WordDraft = ModerationWordRule & { key: number };
type SettingsDraft = Omit<PostModerationSettings, "words"> & {
  words: { enabled: boolean; rules: WordDraft[] };
};

const MATCH_OPTIONS: Array<{ value: ModerationWordRule["match"]; label: string }> = [
  { value: "whole", label: "Целиком" },
  { value: "prefix", label: "Начало слова" },
  { value: "suffix", label: "Конец слова" },
  { value: "contains", label: "Любая часть слова" },
];

function toDraft(settings: PostModerationSettings): SettingsDraft {
  return { ...settings, words: { ...settings.words, rules: settings.words.rules.map((rule, key) => ({ ...rule, key })) } };
}

function wordPayload(words: SettingsDraft["words"]): PostModerationSettings["words"] {
  return {
    enabled: words.enabled,
    rules: words.rules.map(({ text, match, caseSensitive }) => ({ text, match, caseSensitive })),
  };
}

function errorText(reason: unknown, fallback: string): string {
  return reason instanceof Error ? reason.message : fallback;
}

export function ProjectModerationSettings({ projectId }: { projectId: string }) {
  const [draft, setDraft] = useState<SettingsDraft>();
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [wordInput, setWordInput] = useState("");
  const nextRuleKey = useRef(0);

  useEffect(() => {
    const request = new AbortController();
    setLoadError("");
    getPostModeration(projectId, request.signal).then((settings) => {
      if (request.signal.aborted) return;
      nextRuleKey.current = settings.words.rules.length;
      setDraft(toDraft(settings));
    }).catch((reason) => {
      if (!request.signal.aborted) setLoadError(errorText(reason, "Не удалось загрузить правила."));
    });
    return () => request.abort();
  }, [projectId, loadAttempt]);

  if (!draft) return loadError ? <div className="simple-panel settings-panel">
    <p className="field-error" role="alert">{loadError}</p>
    <button className="secondary-button" type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Повторить</button>
  </div> : <p className="panel-muted" role="status">Загружаем правила модерации…</p>;

  function change(updated: SettingsDraft): void {
    setDraft(updated);
    setError("");
    setMessage("");
  }

  function addWord(): void {
    if (!draft || draft.words.rules.length >= 50) return;
    const text = wordInput.trim().replace(/\s+/gu, " ");
    if (!text) return;
    const key = text.normalize("NFC").toLowerCase();
    if (draft.words.rules.some((rule) => rule.text.trim().replace(/\s+/gu, " ").normalize("NFC").toLowerCase() === key)) {
      setError("Это слово или фраза уже есть в списке.");
      return;
    }
    const rule: WordDraft = { key: nextRuleKey.current++, text, match: "whole", caseSensitive: false };
    change({ ...draft, words: { ...draft.words, rules: [...draft.words.rules, rule] } });
    setWordInput("");
  }

  function updateRule(key: number, entry: Partial<ModerationWordRule>): void {
    if (!draft) return;
    change({ ...draft, words: { ...draft.words, rules: draft.words.rules.map((rule) => rule.key === key ? { ...rule, ...entry } : rule) } });
  }

  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const settings = await savePostModeration(projectId, { ...draft, words: wordPayload(draft.words) });
      nextRuleKey.current = settings.words.rules.length;
      setDraft(toDraft(settings));
      setMessage("Правила сохранены.");
    } catch (reason) {
      setError(errorText(reason, "Не удалось сохранить правила."));
    } finally { setSaving(false); }
  }

  return <section className="moderation-settings" aria-labelledby="moderation-title">
    <div className="moderation-intro">
      <h2 id="moderation-title">Модерация публикаций</h2>
      <p className="panel-muted">Проверки перед созданием или изменением поста в этом проекте.</p>
    </div>
    <form className="moderation-rules" onSubmit={(event) => void save(event)}>
      <ModerationRule title="Запрещённые слова и фразы" description="Проверяем заголовок и описание поста."
        icon="shield" enabled={draft.words.enabled} disabled={saving}
        onToggle={() => change({ ...draft, words: { ...draft.words, enabled: !draft.words.enabled } })}>
        <div className="moderation-word-add">
          <label>Слово или фраза<input value={wordInput} maxLength={64} disabled={saving}
            onChange={(event) => setWordInput(event.currentTarget.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); addWord(); } }} /></label>
          <button type="button" className="secondary-button" onClick={addWord}
            disabled={saving || !wordInput.trim() || draft.words.rules.length >= 50}>Добавить</button>
        </div>
        {draft.words.rules.length > 0 && <ul className="moderation-word-list">
          {draft.words.rules.map((rule, index) => <li className="moderation-word-row" key={rule.key}>
            <label>Слово или фраза<input aria-label={"Слово или фраза " + (index + 1)} value={rule.text}
              maxLength={64} required disabled={saving} onChange={(event) => updateRule(rule.key, { text: event.currentTarget.value })} /></label>
            <div className="moderation-match-field"><span>Совпадение</span>
              <AppSelect ariaLabel={"Режим совпадения " + (index + 1)} value={rule.match} disabled={saving}
                options={MATCH_OPTIONS} onChange={(match) => updateRule(rule.key, { match: match as ModerationWordRule["match"] })} />
            </div>
            <label className="moderation-case-label"><input checked={rule.caseSensitive} type="checkbox" disabled={saving}
              onChange={(event) => updateRule(rule.key, { caseSensitive: event.currentTarget.checked })} />Учитывать регистр</label>
            <button type="button" className="moderation-remove" disabled={saving} aria-label={"Удалить правило " + (index + 1)}
              onClick={() => change({ ...draft, words: { ...draft.words, rules: draft.words.rules.filter((entry) => entry.key !== rule.key) } })}>
              <Icon name="close" size={16} />
            </button>
          </li>)}
        </ul>}
        {draft.words.rules.length === 50 && <p className="panel-muted">Добавлено максимум 50 правил.</p>}
      </ModerationRule>
      <ModerationRule title="Частота публикаций" description="Лимит новых постов одного автора в проекте."
        icon="timer" enabled={draft.rate.enabled} disabled={saving}
        onToggle={() => change({ ...draft, rate: { ...draft.rate, enabled: !draft.rate.enabled } })}>
        <div className="moderation-number-row">
          <label>Максимум постов<input type="number" min={1} max={100} required disabled={saving}
            value={draft.rate.maxPosts || ""} onChange={(event) => change({
              ...draft, rate: { ...draft.rate, maxPosts: Number(event.currentTarget.value) },
            })} /></label>
          <label>Период, минуты<input type="number" min={1} max={1440} required disabled={saving}
            value={draft.rate.windowMinutes || ""} onChange={(event) => change({
              ...draft, rate: { ...draft.rate, windowMinutes: Number(event.currentTarget.value) },
            })} /></label>
        </div>
      </ModerationRule>
      <ModerationRule title="Повторяющийся текст" description="Ищем одинаковые посты этого автора в проекте."
        icon="copy" enabled={draft.duplicates.enabled} disabled={saving}
        onToggle={() => change({ ...draft, duplicates: { ...draft.duplicates, enabled: !draft.duplicates.enabled } })}>
        <label className="moderation-time-field">Период проверки, часы<input type="number" min={1} max={720} required disabled={saving}
          value={draft.duplicates.windowHours || ""} onChange={(event) => change({
            ...draft, duplicates: { ...draft.duplicates, windowHours: Number(event.currentTarget.value) },
          })} /></label>
      </ModerationRule>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="moderation-actions">
        <button type="submit" className="primary-button" disabled={saving}>{saving ? "Сохраняем…" : "Сохранить правила"}</button>
        {message && <p className="field-success" role="status">{message}</p>}
      </div>
    </form>
  </section>;
}

function ModerationRule({ title, description, icon, enabled, disabled, onToggle, children }: {
  title: string; description: string; icon: "shield" | "timer" | "copy";
  enabled: boolean; disabled: boolean; onToggle: () => void; children: ReactNode;
}) {
  return <section className="simple-panel moderation-rule" aria-label={title}>
    <div className="moderation-rule-head">
      <span className="moderation-rule-icon"><Icon name={icon} size={17} /></span>
      <div><h3>{title}</h3><p className="panel-muted">{description}</p></div>
      <button type="button" role="switch" aria-label={title} aria-checked={enabled} disabled={disabled}
        className={"switch" + (enabled ? " active" : "")} onClick={onToggle}><span /></button>
    </div>
    {children}
  </section>;
}
