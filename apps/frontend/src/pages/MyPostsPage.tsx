import { LoginPrompt } from "../components/LoginPrompt";
import { PostsFeed, type PostsFeedProps } from "../components/PostsFeed";
import type { User } from "../types";

interface MyPostsPageProps extends Omit<PostsFeedProps, "emptyMessage" | "projectId" | "title"> {
  user: User | null;
  onLogin: () => void;
}

export function MyPostsPage({ user, onLogin, ...feedProps }: MyPostsPageProps) {
  return <>
    <section className="page-heading"><div><p className="eyebrow">Личное</p><h1>Мои публикации</h1><p>Все ваши публикации во всех проектах.</p></div></section>
    {user ? <PostsFeed {...feedProps} emptyMessage="У вас пока нет публикаций. Создайте первую в любом проекте." /> : <LoginPrompt onLogin={onLogin} />}
  </>;
}
