import { redirect } from "next/navigation";

/*
 * 없는 경로로 들어오면 조용히 오늘 화면으로 보낸다.
 *
 * ngrok 고정 도메인(설정의 web.ngrokDomain)을 다른 앱과 돌려쓰면, 폰 사파리가 같은 origin 의
 * 다른 앱 경로를 자동완성해 붙여 보낸다. 주소창에 도메인만 쳐도 엉뚱한 404 로 떨어지므로 여기서 받아 준다.
 * 라우트가 몇 개뿐이라 가릴 진짜 404 도 없다.
 *
 * not-found.tsx 가 아니라 catch-all 라우트에서 받는다. not-found 안에서 redirect() 를 부르면
 * 그 서버 컴포넌트가 매번 throw 하고, dev 의 React Server Components 성능 트랙이 그 실패를
 * performance.measure 로 적으며 음수 타임스탬프로 터진다(측정 구간의 start 만 0 으로 깎고
 * end 는 그대로 넘기는데, dev 서버와 브라우저의 시간 원점이 달라 end 가 음수가 된다).
 * 화면에 빨간 오버레이가 뜰 뿐 리다이렉트 자체는 되지만, 콘솔이 매번 더러워진다.
 * 같은 redirect() 라도 일반 페이지(/monthly)에서는 이 경로를 타지 않는다.
 */
export const dynamic = "force-dynamic";

export default function Unmatched() {
  redirect("/");
}
