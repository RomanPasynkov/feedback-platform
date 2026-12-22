import { PostsFeed, type PostsFeedProps } from "../components/PostsFeed";

export function GlobalFeedPage(props: Omit<PostsFeedProps, "emptyMessage" | "projectId" | "title">) {
  return <>
    <section className="page-heading"><div><p className="eyebrow">Сообщество</p><h1>Лента</h1><p>Публикации из всех проектов.</p></div></section>
    <PostsFeed {...props} emptyMessage="Публикаций пока нет. Откройте проект, чтобы создать первую." />
  </>;
}
