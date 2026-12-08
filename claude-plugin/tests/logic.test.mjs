import { internals } from '../hooks/voto-guard.mjs'
const { scan, treeOf, parsePs, portTokenIn, runScriptOf, STOP_RE } = internals
let fail = 0
const eq = (name, got, want) => {
  const g = JSON.stringify(got), w = JSON.stringify(want)
  if (g !== w) { console.log(`FAIL ${name}\n  got  ${g}\n  want ${w}`); fail++ } else console.log(`ok   ${name}`)
}
const P = '5001'
const kills = (cmd) => scan(cmd, P).kills.map(k => k.mentionsPort ? 'port' : k.pids ? `pids:${k.pids}` : `pgrep:${k.pgrep.join(' ')}`)
const starts = (cmd) => scan(cmd, P).starts.map(s => `${s.script ?? 'direct'}@${s.dir ?? '.'}`)

// --- 끄기 탐지 (2026-10-29 실제로 Voto 를 죽인 명령들)
eq('pkill next-server', kills('cd x/web && pkill -f "next dev -p 3123"; pkill -f "next-server"; npm test'), ['pgrep:-f next dev -p 3123', 'pgrep:-f next-server'])
eq('pkill next dev 둘', kills('pkill -f "next dev"; pkill -f next-server; sleep 1'), ['pgrep:-f next dev', 'pgrep:-f next-server'])
eq('pkill 시그널 제거', kills('pkill -9 -f node'), ['pgrep:-f node'])
eq('killall node', kills('killall node'), ['pgrep:^(node)$'])
eq('killall -9 -m', kills('killall -9 -m "next.*"'), ['pgrep:next.*'])
eq('kill 숫자', kills('kill 1234 5678'), ['pids:1234,5678'])
eq('kill -9 숫자', kills('kill -9 1234'), ['pids:1234'])
eq('kill 그룹', kills('kill -- -1234'), ['pids:-1234'])
eq('kill 변수는 넘김', kills('kill $pids'), [])
eq('lsof 5001 xargs kill', kills('lsof -ti:5001 | xargs kill'), ['port'])
eq('kill $(lsof 5001)', kills('kill $(lsof -t -i :5001)'), ['port'])
eq('fuser -k', kills('fuser -k 5001/tcp'), ['port'])
eq('kill-port', kills('npx kill-port 5001'), ['port'])
eq('다른 포트 끄기는 통과', kills('lsof -ti:3100 -sTCP:LISTEN | xargs kill'), [])
eq('다른 포트 kill $(…)', kills('p=$(lsof -i :3100 -sTCP:LISTEN -t); [ -n "$p" ] && kill $p'), [])
eq('5001 은 언급만', kills('curl localhost:5001/'), [])
eq('15001 은 다른 포트', kills('lsof -ti:15001 | xargs kill'), [])
eq('skill 단어', kills('cat skills/x/SKILL.md'), [])

// --- 띄우기 탐지
eq('next dev -p 5001', starts('cd ../other && npx next dev -p 5001'), ['direct@../other'])
eq('--port=5001', starts('vite --port=5001'), ['direct@.'])
eq('PORT=5001', starts('PORT=5001 npm start'), ['direct@.'])
eq('http.server', starts('python3 -m http.server 5001'), ['direct@.'])
eq('npm run dev → 스크립트 확인', starts('cd ~/x && npm run dev'), ['dev@~/x'])
eq('pnpm dev', starts('pnpm dev'), ['dev@.'])
eq('포트 덮으면 통과', starts('npm run dev -- -p 3107'), [])
eq('PORT 덮으면 통과', starts('PORT=3000 npm run dev'), [])
eq('다른 포트', starts('npx next dev -p 3100'), [])
eq('npm install 아님', starts('npm install && npm test'), [])
eq('curl 아님', starts('curl -s http://localhost:5001/'), [])

eq('portToken -p', portTokenIn(['dev', '-p', '5001'], P), true)
eq('portToken ngrok 맨 숫자 아님', portTokenIn(['http', '--url=x', '5001'], P), false)
eq('runScript yarn', runScriptOf('yarn', ['dev']), 'dev')
eq('runScript npm test', runScriptOf('npm', ['test']), null)

// --- Voto 프로세스 묶음
const ps = parsePs(`
    1     0     1 /sbin/launchd
  500     1   500 -zsh
  900   500   900 python3 spawn.py
 1000     1  1000 npm run dev
 1001  1000  1000 node /Users/me/voto/web/node_modules/.bin/next dev -p 5001
 1002  1001  1000 next-server (v16.4.3)
 1003  1002  1000 node worker.js
 2000     1  2000 npm run dev -- -p 3100
 2001  2000  2000 next-server (v16.4.3)
`)
const tree = treeOf(ps, [1002])
eq('묶음 pid', [...tree.pids].sort(), [1000, 1001, 1002, 1003])
eq('묶음 pgid', [...tree.pgids], [1000])
eq('launchd 는 안 올라감', tree.pids.has(1), false)

// --- 사용자 끄기 요청
eq('개발 서버 꺼줘', STOP_RE.test('개발 서버 꺼줘'), true)
eq('voto 내려', STOP_RE.test('voto 내려줘'), true)
eq('웹페이지 다시 띄워', STOP_RE.test('웹페이지 다시 띄워줘'), true)
eq('무관', STOP_RE.test('오늘 할일 추가'), false)

console.log(fail === 0 ? '\n전부 통과' : `\n${fail}개 실패`)
process.exit(fail ? 1 : 0)
