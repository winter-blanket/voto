# Tech Stack

## 개요
기록 폴더(마크다운 파일)를 데이터 소스로 사용하는 할 일 관리 Mac 앱.
기록 폴더 위치는 기기마다 `~/.config/voto/config.json` 의 `vault` 로 정한다.

## 앱
- **Swift** + **SwiftUI**
- macOS 15+ (Sequoia)
- Xcode 프로젝트

## 데이터
- 별도 데이터베이스 없음 — Obsidian Vault의 마크다운 파일이 곧 저장소
- Swift `FileManager`로 직접 읽기/쓰기

## 데이터 소스

기록 폴더 기준 상대 경로.

- `para/todo.md` — 전체 할 일 목록
- `para/project/`, `para/area/`, `para/resource/` — 상위 항목별 문서 (TODO 섹션 포함)
- `daily/` — 데일리 노트

## 주요 기능
- 할 일 조회 / 추가 / 완료 / 삭제
- 할 일 완료 시 todo.md에서 삭제, 상위 항목 문서와 데일리 노트에서 완료 체크
- 할 일을 데일리 노트에 추가 시 상위 항목 문서에 날짜 로그 기록
- 상위 항목(project, area, resource)별 그룹핑 뷰

## 폴더 구조
```
app/
└── Voto/
    ├── VotoApp.swift        # 앱 진입점
    ├── Models/              # 데이터 모델 (Todo, Project 등)
    ├── Views/               # SwiftUI 뷰
    ├── Services/            # 마크다운 파싱, 파일 I/O
    └── Voto.xcodeproj
```
