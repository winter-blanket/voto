import { Card } from "@/components/Card";
import type { VotoConfigState } from "@/lib/voto-config";

/*
 * 기기별 설정 파일(~/.config/voto/config.json)이 없거나 기록 폴더를 못 찾을 때 홈 화면 대신 그린다.
 * 무엇을 어디에 만들면 되는지만 짧게 밝힌다 — 설정을 고치면 새로고침만으로 화면이 돌아온다.
 */
const EXAMPLE = `{
  "vault": "~/Documents/voto-data",
  "workspaces": ["개인", "회사"]
}`;

const REASONS: Record<Exclude<VotoConfigState, { ok: true }>["reason"], string> = {
  missing: "설정 파일이 없어요.",
  invalid: "설정 파일을 JSON 으로 읽지 못했어요.",
  "no-vault": "설정 파일에 기록 폴더(vault)가 없어요.",
  "vault-missing": "설정한 기록 폴더가 없어요.",
};

export function SetupNotice({ state }: { state: Exclude<VotoConfigState, { ok: true }> }) {
  return (
    <main className="flex flex-col gap-lg px-md py-lg">
      <h1 className="text-h2 text-foreground">Voto 설정이 필요해요</h1>

      <Card className="flex flex-col gap-sm">
        <p className="text-body-md-bold">{REASONS[state.reason]}</p>
        <p className="text-body-md text-muted break-all">{state.vault ?? state.path}</p>
      </Card>

      <section className="flex flex-col gap-sm">
        <p className="text-body-md text-foreground">
          아래 파일을 만들고 할 일·노트를 둘 폴더를 <code>vault</code> 에 적어 주세요.
        </p>
        <p className="text-body-md-bold text-foreground break-all">{state.path}</p>
        <pre className="overflow-x-auto rounded-lg bg-surface p-md text-label text-foreground">{EXAMPLE}</pre>
        <p className="text-label text-muted">
          기록 폴더 안에는 <code>daily/</code>·<code>para/todo.md</code>·<code>photos/</code> 가 놓여요. 비어 있어도
          괜찮아요. 저장하고 새로고침하면 바로 반영돼요.
        </p>
      </section>
    </main>
  );
}
