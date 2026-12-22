import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { createComment, deleteComment, getComments, updateComment, voteForComment } from "../api";
import type { PostComment } from "../types";
import { Avatar } from "./Avatar";
import { VoteControls } from "./VoteControls";

interface CommentsSectionProps {
  postId: string;
  userId?: string;
  canDeleteOthers: boolean;
  onLogin: () => void;
  previewPath?: string;
}

const dateFormatter = new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" });
const PREVIEW_COUNT = 3;

export function CommentsSection({ postId, userId, canDeleteOthers, onLogin, previewPath }: CommentsSectionProps) {
  const headingId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [comments, setComments] = useState<PostComment[] | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const shouldLoad = !previewPath || nearViewport;
  // One extra row tells the preview whether there are more comments.
  const limit = previewPath ? PREVIEW_COUNT + 1 : undefined;
  const visibleComments = previewPath ? comments?.slice(0, PREVIEW_COUNT) : comments;
  const hasMore = Boolean(previewPath && comments && comments.length > PREVIEW_COUNT);

  useEffect(() => {
    if (shouldLoad || !sectionRef.current) return;
    if (typeof IntersectionObserver === "undefined") { setNearViewport(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setNearViewport(true);
    }, { rootMargin: "240px 0px" });
    observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, [shouldLoad]);

  useEffect(() => {
    if (!shouldLoad) return;
    const controller = new AbortController();
    getComments(postId, { limit, signal: controller.signal }).then((items) => {
      if (!controller.signal.aborted) setComments(items);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Не удалось загрузить комментарии");
    });
    return () => controller.abort();
  }, [postId, limit, shouldLoad, loadAttempt]);

  async function run(action: () => Promise<void>): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Не удалось выполнить действие");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function replace(updated: PostComment) {
    setComments((items) => items?.map((item) => item.id === updated.id ? updated : item) ?? null);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !comments) return;
    void run(async () => {
      const created = await createComment(postId, body);
      setComments((items) => [...(items ?? []), created].slice(0, limit));
      setDraft("");
      setNotice(previewPath && comments.length >= PREVIEW_COUNT
        ? "Комментарий добавлен. Он доступен на странице публикации."
        : "Комментарий добавлен.");
    });
  }

  return <section ref={sectionRef} className={previewPath ? "comments-section comments-section-inline" : "simple-panel comments-section"} aria-labelledby={headingId}>
    <div className="panel-heading">
      {previewPath ? <h4 id={headingId}>Комментарии{comments ? ` · ${hasMore ? `${PREVIEW_COUNT}+` : comments.length}` : ""}</h4> :
        <h2 id={headingId}>Комментарии</h2>}
      {previewPath ? <Link className="post-discussion-link" to={previewPath}>Все комментарии →</Link> :
        comments && <span>{comments.length}</span>}
    </div>
    {error && <p className="field-error" role="alert">{error}</p>}
    {notice && <p className="field-success" role="status">{notice}</p>}
    {!shouldLoad ? null : comments === null ? (error ?
      <button className="secondary-button" type="button" onClick={() => { setError(""); setLoadAttempt((attempt) => attempt + 1); }}>Повторить загрузку</button> :
      <p className="panel-muted" role="status">Загружаем комментарии…</p>) : <>
      {userId ? <form className="comment-form" onSubmit={submit}>
        <label>Ваш комментарий<textarea value={draft} onChange={(event) => setDraft(event.target.value)}
          rows={3} maxLength={2000} disabled={busy} required /></label>
        <button className="primary-button" type="submit" disabled={busy || !draft.trim()}>Отправить комментарий</button>
      </form> : <div className="comment-login"><p className="panel-muted">Войдите, чтобы комментировать и голосовать.</p>
        <button className="secondary-button" type="button" onClick={onLogin}>Войти</button></div>}
      {comments.length === 0 ? <p className="panel-muted">Комментариев пока нет.</p> : <div className="comments-list">
        {visibleComments?.map((comment) => <CommentCard key={comment.id} comment={comment} busy={busy}
          canEdit={comment.authorId === userId} canDelete={Boolean(userId && (comment.authorId === userId || canDeleteOthers))}
          onVote={(value) => {
            if (!userId) { onLogin(); return; }
            void run(async () => replace(await voteForComment(postId, comment.id, comment.currentUserVote === value ? 0 : value)));
          }}
          onEdit={(body) => run(async () => replace(await updateComment(postId, comment.id, body)))}
          onDelete={() => {
            if (!window.confirm("Удалить этот комментарий?")) return;
            void run(async () => {
              await deleteComment(postId, comment.id);
              setComments((items) => items?.filter((item) => item.id !== comment.id) ?? null);
              if (hasMore) {
                try { setComments(await getComments(postId, { limit })); }
                catch { throw new Error("Комментарий удалён, но не удалось обновить список."); }
              }
            });
          }} />)}
      </div>}
    </>}
  </section>;
}

function CommentCard({ comment, busy, canEdit, canDelete, onVote, onEdit, onDelete }: {
  comment: PostComment; busy: boolean; canEdit: boolean; canDelete: boolean;
  onVote: (value: -1 | 1) => void; onEdit: (body: string) => Promise<boolean>; onDelete: () => void;
}) {
  const [edit, setEdit] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = edit?.trim();
    if (body && await onEdit(body)) setEdit(null);
  }

  return <article className="comment-card">
    <VoteControls score={comment.score} currentVote={comment.currentUserVote} busy={busy} onVote={onVote} isComment />
    <div className="comment-content">
      <div className="comment-meta">
        <span className="comment-author">
          {comment.authorId && comment.authorName && <Avatar className="byline-avatar" id={comment.authorAvatarId} kind="users" name={comment.authorName} />}
          <strong>{comment.authorName ?? "Автор удалён"}</strong>
        </span>
        <time dateTime={comment.createdAt}>{dateFormatter.format(new Date(comment.createdAt))}</time>
        {comment.editedAt && <span>Изменён</span>}
      </div>
      {edit !== null ? <form className="comment-form" onSubmit={(event) => void submit(event)}>
        <label>Текст комментария<textarea value={edit} onChange={(event) => setEdit(event.target.value)}
          rows={3} maxLength={2000} disabled={busy} required /></label>
        <div className="comment-form-actions">
          <button className="primary-button" type="submit" disabled={busy || !edit.trim()}>Сохранить</button>
          <button className="secondary-button" type="button" disabled={busy} onClick={() => setEdit(null)}>Отмена</button>
        </div>
      </form> : <>
        <p className="comment-text">{comment.body}</p>
        {(canEdit || canDelete) && <div className="post-actions">
          {canEdit && <button type="button" disabled={busy} onClick={() => setEdit(comment.body)}>Изменить</button>}
          {canDelete && <button className="danger-link" type="button" disabled={busy} onClick={onDelete}>Удалить комментарий</button>}
        </div>}
      </>}
    </div>
  </article>;
}
