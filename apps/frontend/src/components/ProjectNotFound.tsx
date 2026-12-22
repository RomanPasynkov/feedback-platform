import { NavLink } from "react-router-dom";

export function ProjectNotFound({ loaded }: { loaded: boolean }) {
  return <div className="empty-state">{loaded ? "Проект не найден." : "Загружаем проект…"}
    {loaded && <div className="prompt-action"><NavLink className="primary-button" to="/projects">К каталогу проектов</NavLink></div>}
  </div>;
}
