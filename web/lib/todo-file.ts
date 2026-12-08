import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";

import { parseTodoItem, type ProjectGroup, type Todo } from "./daily-note";
import { vaultPaths, workspaceOrder } from "./voto-config.ts";

/*
 * `<vault>/para/todo.md` — 데일리 노트에 올리기 전의 전체 할 일 목록을 읽어온다.
 * 데일리 노트가 "오늘 손댈 일"이라면 이 파일은 "들고 있는 일 전부"다.
 * 마크다운이 원본(SSOT)이고 이 웹은 읽기만 한다 — 문서 규격은 claude-plugin/skills/voto-notes/SKILL.md 참고.
 *
 * 파일 형태:
 *   # 회사
 *   ### [프로젝트 이름](프로젝트%20이름.md)
 *   - [ ] (+1) 할 일 제목
 *   # 미분류
 *   - [ ] 어느 프로젝트에도 안 붙은 할 일
 *
 * `# 제목`은 소속(개인·회사·미분류 등), `### 제목`은 프로젝트다.
 * 할 일 줄 규격(`(+N)` 등)은 데일리 노트와 같아서 parseTodoItem 을 같이 쓴다.
 *
 * Favorite(요즘 집중하는 프로젝트)은 todo.md 가 아니라 상위 항목 문서 frontmatter 에 적혀 있어
 * 따로 읽어 붙인다 — claude-plugin/skills/voto-notes/SKILL.md §4.
 */
export type BacklogProject = ProjectGroup & {
  /** 상위 항목 문서 frontmatter 의 `favorite: true` — 요즘 집중하는 프로젝트. */
  favorite: boolean;
};

export type OwnerGroup = {
  /** 소속 — `개인`·`회사`·`미분류` 같은 `# 제목`. */
  owner: string;
  projects: BacklogProject[];
};

/** todo.md·상위 항목 문서는 설정 파일의 기록 폴더(vault) 아래 `para/` 에 있다. */
const todoFile = () => vaultPaths().todoFile;
const projectDir = () => vaultPaths().projectDir;

/** favorite 을 붙이기 전의 중간 모양. */
type OwnerDraft = { owner: string; projects: ProjectGroup[] };

/** 프로젝트 제목에서 이름만 남긴다 — `[이름](링크)`·`[[이름]]`·평문을 모두 받는다. */
function projectName(heading: string): string {
  const wiki = heading.match(/\[\[([^\]]+)\]\]/);
  if (wiki) return wiki[1].trim();

  const link = heading.match(/^\[([^\]]+)\]\(/);
  if (link) return link[1].trim();

  return heading.trim();
}

function parse(markdown: string): OwnerDraft[] {
  const owners: OwnerDraft[] = [];
  let owner: OwnerDraft | null = null;
  let project: ProjectGroup | null = null;
  let lastTop: Todo | null = null;

  for (const line of markdown.split("\n")) {
    // `#` 뒤에 바로 공백이 와야 소속 제목이다 — `###`(프로젝트)는 여기에 걸리지 않는다.
    const ownerHeading = line.match(/^#\s+(.*)$/);
    if (ownerHeading) {
      owner = { owner: ownerHeading[1].trim(), projects: [] };
      owners.push(owner);
      project = null;
      lastTop = null;
      continue;
    }

    const projectHeading = line.match(/^###\s+(.*)$/);
    if (projectHeading) {
      if (!owner) continue;
      project = { project: projectName(projectHeading[1]), todos: [] };
      owner.projects.push(project);
      lastTop = null;
      continue;
    }

    const item = parseTodoItem(line);
    if (!item || !owner) continue;

    // `# 미분류` 처럼 프로젝트 제목 없이 바로 나오는 할 일은 이름 없는 묶음에 담는다.
    if (!project) {
      project = { project: "", todos: [] };
      owner.projects.push(project);
    }

    if (item.indent > 0 && lastTop) {
      lastTop.children.push(item.todo);
    } else {
      project.todos.push(item.todo);
      lastTop = item.todo;
    }
  }

  return owners;
}

/** 상위 항목 문서 frontmatter 에서 읽어오는 값. */
type ProjectMeta = {
  favorite: boolean;
  /** 문서가 있고 `status` 가 `Done` 이 아니다 — 할 일이 없어도 제목을 보여줄 프로젝트다. */
  active: boolean;
};

/**
 * 상위 항목 문서(`para/project/<소속>/<이름>.md`)의 frontmatter 에서 `favorite`·`status` 를 읽는다.
 * 소속 폴더 이름이 todo.md 의 `# 제목` 과 같아서 경로를 바로 맞출 수 있다.
 * 문서가 없으면(`미분류` 처럼 폴더가 없는 소속, 지운 프로젝트) favorite 도 아니고 진행 중도 아니다.
 */
async function readProjectMeta(owner: string, project: string): Promise<ProjectMeta> {
  if (!project) return { favorite: false, active: false };

  try {
    const doc = await readFile(resolve(projectDir(), owner, `${project}.md`), "utf8");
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
 * todo.md 는 진행 중인 프로젝트를 빈 섹션으로도 남겨 두는데(claude-plugin/skills/voto-notes/SKILL.md §4), 화면에서도
 * 그 프로젝트 이름은 남긴다 — 들고 있는 프로젝트 전부가 한눈에 보이게 한다.
 * `status: Done` 이거나 문서가 없는 프로젝트는 할 일이 없으면 보여줄 이유가 없어 뺀다.
 */
async function withFavorites(owners: OwnerDraft[]): Promise<OwnerGroup[]> {
  return Promise.all(
    owners.map(async ({ owner, projects }) => {
      const withMeta = await Promise.all(
        projects.map(async (p) => ({ ...p, ...(await readProjectMeta(owner, p.project)) })),
      );
      return {
        owner,
        projects: withMeta.filter((p) => p.todos.length > 0 || p.active),
      };
    }),
  );
}

/**
 * 소속은 설정 파일의 `workspaces` 순서를 먼저 따르고, 거기 없는 소속(미분류 등)은 그 뒤에 가나다순.
 * 같은 소속 안에서는 Favorite 을 먼저 놓고, 그 안에서 프로젝트 이름 가나다순으로 정렬한다
 * — 요즘 손대는 프로젝트가 목록 맨 위에 오게 하는 규칙이다(claude-plugin/skills/voto-notes/SKILL.md §4).
 */
export function sortOwners(owners: OwnerGroup[], order: string[]): OwnerGroup[] {
  const rank = (name: string) => {
    const i = order.indexOf(name);
    return i === -1 ? order.length : i;
  };

  return owners
    .map(({ owner, projects }) => ({
      owner,
      projects: [...projects].sort(
        (a, b) =>
          Number(b.favorite) - Number(a.favorite) || a.project.localeCompare(b.project, "ko"),
      ),
    }))
    .filter((o) => o.projects.length > 0)
    .sort((a, b) => rank(a.owner) - rank(b.owner) || a.owner.localeCompare(b.owner, "ko"));
}

/** todo.md 전체를 소속 → 프로젝트 → 할 일로 읽는다. 파일이 없으면 빈 목록이다. */
export async function readTodoFile(): Promise<OwnerGroup[]> {
  try {
    return sortOwners(await withFavorites(parse(await readFile(todoFile(), "utf8"))), workspaceOrder());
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
