# Argo App

마크다운 데일리 노트의 할 일을 창 위 pane 에 띄우고 완료 처리까지 하는 macOS 앱 (Swift/SwiftUI, macOS 15+).

## 구조

- `Argo/` — macOS 네이티브 앱 (Xcode 프로젝트)
- `argo-app-docs/` — 앱 기획 문서 (기술 스택)

## 빌드 및 설치

Xcode 가 설치돼 있어야 한다. 저장소를 받은 뒤 다음 한 줄이면 된다.

```bash
./Argo/build-and-install.sh          # 빌드 → /Applications/Argo.app 교체 → 실행
./Argo/build-and-install.sh --no-run # 실행은 생략
```

유니버설(arm64 + x86_64) Release 로 빌드하고, 개발자 계정 없이 로컬 서명(ad-hoc)한다. 실행 중인 Argo 는 종료한 뒤 바꿔 끼운다.

Xcode 에서 직접 열려면 `Argo/Argo.xcodeproj` 를 연다 (스킴 `Argo`).

## 기록 폴더

앱은 기기마다 하나씩 두는 설정 파일 `~/.config/argo/config.json` 에서 기록 폴더를 읽는다 (환경 변수 `ARGO_CONFIG` 로 다른 경로를 줄 수 있다).

```json
{
  "vault": "~/notes/argo"
}
```

- `vault` — 기록 폴더. 안에 `daily/YYYY-MM/YYYY-MM-DD.md`, `todo.md`, `projects/<프로젝트>.md`, `archive/archived-todo.md` 를 둔다.

설정 파일이 없거나 폴더를 찾을 수 없으면 앱 창에 폴더 고르기 안내가 뜬다. 나중에 바꾸려면 **Argo → 설정…(⌘,) → 기록 폴더 → 변경…** 을 누른다. 고른 폴더는 설정 파일의 `vault` 에 저장되고(다른 키는 그대로 둔다), 앱을 다시 켜지 않아도 바로 반영된다.
