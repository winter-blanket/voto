import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";

import { parseTodoItem, type ProjectGroup, type Todo } from "./daily-note";
import { vaultPaths } from "./argo-config.ts";

/*
 * `<vault>/todo.md` — 데일리 노트에 올리기 전의 전체 할 일 목록을 읽어온다.
 * 데일리 노트가 "오늘 손댈 일"이라면 이 파일은 "들고 있는 일 전부"다.
 * 마크다운이 원본(SSOT)이고 이 웹은 읽기만 한다 — 문서 규격은 claude-plugin/skills/argo-notes/SKILL.md 참고.
 *
 * 파일 형태:
 *   - [ ] 어느 프로젝트에도 안 붙은 할 일          ← 프로젝트 제목 앞의 할 일은 이름 없는 묶음(미분류)
 *   ### [프로젝트 이름](projects/프로젝트%20이름.md)
 *   - [ ] (+1) 할 일 제목
 *
 * `### 제목`은 프로젝트다. 기록 폴더 하나가 컴퓨터 하나의 기록이라 소속 층은 없다.
 * (옛 `# 소속` 제목이 남은 파일도 읽는다 — 제목은 건너뛰고 프로젝트를 이어 붙인다.)
 * 할 일 줄 규격(`(+N)` 등)은 데일리 노트와 같아서 parseTodoItem 을 같이 쓴다.
 *
 * Favorite(요즘 집중하는 프로젝트)은 todo.md 가 아니라 상위 항목 문서 frontmatter 에 적혀 있어
 * 따로 읽어 붙인다 — claude-plugin/skills/argo-notes/SKILL.md §4.
 */
export type BacklogProject = ProjectGroup & {
  /** 상위 항목 문서 frontmatter 의 `favorite: true` — 요즘 집중하는 프로젝트. */
  favorite: boolean;
};

/** todo.md·상위 항목 문서는 설정 파일의 기록 폴더(vault) 바로 아래 `todo.md`·`projects/` 에 있다. */
const todoFile = () => vaultPaths().todoFile;
const projectDir = () => vaultPaths().projectDir;

/** 프로젝트 제목에서 이름만 남긴다 — `[이름](링크)`·`[[이름]]`·평문을 모두 받는다. */
function projectName(heading: string): string {
  const wiki = heading.match(/\[\[([^\]]+)\]\]/);
  if (wiki) return wiki[1].trim();

  const link = heading.match(/^\[([^\]]+)\]\(/);
  if (link) return link[1].trim();

  return heading.trim();
}

function parse(markdown: string): ProjectGroup[] {
  const projects: ProjectGroup[] = [];
  let project: ProjectGroup | null = null;
  let lastTop: Todo | null = null;

  for (const line of markdown.split("\n")) {
    // 옛 `# 소속` 제목: 건너뛰되 앞 프로젝트에 할 일이 이어 붙지 않게 끊는다.
    if (/^#\s+/.test(line)) {
      project = null;
      lastTop = null;
      continue;
    }

    const projectHeading = line.match(/^###\s+(.*)$/);
    if (projectHeading) {
      project = { project: projectName(projectHeading[1]), todos: [] };
      projects.push(project);
      lastTop = null;
      continue;
    }

    const item = parseTodoItem(line);
    if (!item) continue;

    // 프로젝트 제목 없이 바로 나오는 할 일은 이름 없는 묶음에 담는다.
    if (!project) {
      project = { project: "", todos: [] };
      projects.push(project);
    }

    if (item.indent > 0 && lastTop) {
      lastTop.children.push(item.todo);
    } else {
      project.todos.push(item.todo);
      lastTop = item.todo;
    }
  }

  return projects;
}

/** 상위 항목 문서 frontmatter 에서 읽어오는 값. */
type ProjectMeta = {
  favorite: boolean;
  /** 문서가 있고 `status` 가 `Done` 이 아니다 — 할 일이 없어도 제목을 보여줄 프로젝트다. */
  active: boolean;
};

/**
 * 상위 항목 문서(`projects/<이름>.md`)의 frontmatter 에서 `favorite`·`status` 를 읽는다.
 * 문서가 없으면(지운 프로젝트, 이름 없는 묶음) favorite 도 아니고 진행 중도 아니다.
 */
async function readProjectMeta(project: string): Promise<ProjectMeta> {
  if (!project) return { favorite: false, active: false };

  try {
    const doc = await readFile(resolve(projectDir(), `${project}.md`), "utf8");
    const frontmatter = doc.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
    return {
      favorite: /^favorite:\s*true\s*$/m.test(frontmatter),
      active: !/^status:\s*Done\s*$/im.test(frontmatter),
    };
  } catch {
    return { favorite: false, active: false };
  }
}

/**
 * favorite 을 붙이고, 할 일이 없는 프로젝트 중 끝난 것만 덜어낸다.
 * todo.md 는 진행 중인 프로젝트를 빈 섹션으로도 남겨 두는데(claude-plugin/skills/argo-notes/SKILL.md §4), 화면에서도
 * 그 프로젝트 이름은 남긴다 — 들고 있는 프로젝트 전부가 한눈에 보이게 한다.
 * `status: Done` 이거나 문서가 없는 프로젝트는 할 일이 없으면 보여줄 이유가 없어 뺀다.
 */
async function withFavorites(projects: ProjectGroup[]): Promise<BacklogProject[]> {
  const withMeta = await Promise.all(
    projects.map(async (p) => ({ ...p, ...(await readProjectMeta(p.project)) })),
  );
  return withMeta.filter((p) => p.todos.length > 0 || p.active);
}

/**
 * 이름 없는 묶음(미분류)을 맨 위에 두고, Favorite 을 먼저, 그 안에서 프로젝트 이름 가나다순으로 정렬한다
 * — 요즘 손대는 프로젝트가 목록 맨 위에 오게 하는 규칙이다(claude-plugin/skills/argo-notes/SKILL.md §4).
 */
export function sortProjects(projects: BacklogProject[]): BacklogProject[] {
  return [...projects].sort(
    (a, b) =>
      Number(a.project !== "") - Number(b.project !== "") ||
      Number(b.favorite) - Number(a.favorite) ||
      a.project.localeCompare(b.project, "ko"),
  );
}

/** todo.md 전체를 프로젝트 → 할 일로 읽는다. 파일이 없으면 빈 목록이다. */
export async function readTodoFile(): Promise<BacklogProject[]> {
  try {
    return sortProjects(await withFavorites(parse(await readFile(todoFile(), "utf8"))));
  } catch {
    return [];
  }
}

/** todo.md 의 마지막 수정 시각. 화면이 이 값으로 변경을 감지해 새로고침한다. */
export async function todoFileVersion(): Promise<number> {
  try {
    const { mtimeMs } = await stat(todoFile());
    return mtimeMs;
  } catch {
    return 0;
  }
}
