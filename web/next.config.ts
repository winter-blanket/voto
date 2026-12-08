import type { NextConfig } from "next";
import { readWebConfig } from "./scripts/voto-config.mjs";

/*
 * ngrok 고정 도메인은 컴퓨터마다 달라 기기별 설정(~/.config/voto/config.json 의 web.ngrokDomain)에서 읽는다.
 * 설정을 바꾸면 dev 서버가 이 파일을 다시 읽을 때(재시작) 반영된다.
 */
const { ngrokDomain } = readWebConfig();

const nextConfig: NextConfig = {
  /*
   * 핸드폰(같은 Wi-Fi)에서 `npm run dev:lan` 으로 띄운 개발 서버를 볼 때 필요하다.
   * dev 서버는 localhost 가 아닌 origin 의 /_next/* 요청을 기본으로 403 으로 막는데,
   * 그러면 HTML·CSS 는 오는데 JS 청크만 막혀 하이드레이션이 안 되고 버튼이 죽는다.
   * 사설망 대역을 허용해 두면 DHCP 로 IP 가 바뀌어도 계속 쓸 수 있다.
   */
  allowedDevOrigins: [
    "localhost",
    "127.0.0.1",
    "172.*.*.*",
    "192.168.*.*",
    "10.*.*.*",
    "*.local",
    // 공유기 무선 격리(AP isolation)로 같은 Wi-Fi 안에서도 폰 → 맥 직접 접속이 막힌다.
    // 그때는 ngrok 고정 도메인으로 우회한다. `npm run tunnel` 참고.
    ...(ngrokDomain ? [ngrokDomain] : []),
  ],

  // 화면 왼쪽 아래 Next.js dev 인디케이터를 띄우지 않는다(모바일에서 화면을 가린다).
  // 컴파일·런타임 에러는 이 설정과 무관하게 그대로 표시된다.
  devIndicators: false,
};

export default nextConfig;
