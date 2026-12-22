import { ProjectsPage, type ProjectsPageProps } from "./ProjectsPage";

export function MyProjectsPage(props: ProjectsPageProps) {
  return <ProjectsPage {...props} onlyMine />;
}
