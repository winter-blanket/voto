#!/usr/bin/env python3
"""Claude Code 대화 기록(jsonl)에서 날짜별·모델별 토큰과 API 환산 비용을 계산해 voto 데이터에 쌓는다.

  python3 scripts/token-usage.py            # 아직 없는 날(시작일 ~ 어제)만 계산해 <vault>/token-usage.json 에 더한다
  python3 scripts/token-usage.py --recompute 2026-10-20   # 그날을 다시 계산해 덮는다
  python3 scripts/token-usage.py --report   # 쌓인 기록을 표로 본다

경로는 기기별 Voto 설정(환경변수 VOTO_CONFIG, 없으면 ~/.config/voto/config.json)에서 읽는다.
  - 결과 파일: <vault>/token-usage.json
  - 대화 기록: claudeConfigDirs(기본 ["~/.claude"]) 마다 <폴더>/projects/**/*.jsonl
  - 주간 사용률 기록: claudeConfigDirs 중 <폴더>/rate-limit-log.jsonl 이 있는 것 전부

시작일은 결과 파일의 "start" 다. 파일이 아직 없으면(처음 돌리는 컴퓨터) 어제로부터 30일 전을 시작일로
잡아 파일에 적는다 — Claude Code 가 대화 기록을 기본 30일만 남기므로 그보다 앞은 대개 셀 기록이 없다.

주간 한도 몫(weekly.pct)은 Max 요금제 7일 한도 중 그날 쓴 비율(%)이다. 출처는 상태 줄 래퍼
(scripts/rate-limit-tap.mjs)가 쌓는 rate-limit-log.jsonl 이라 래퍼를 건 뒤부터만 있다. Claude Code 가 주는
값이 정수 % 라 하루 몫도 1% 단위로 거칠고, claude.ai 앱 사용분도 같은 한도에서 빠진다.

한번 적은 날은 다시 계산하지 않는다 — Claude Code 가 오래된 대화 기록을 지우므로(기본 30일)
나중에 다시 세면 값이 줄어든다. 날짜는 voto 의 하루 경계(새벽 5시, lib/daily-note.ts DAY_START_HOUR)를 따른다.
"""
import argparse, collections, glob, json, os, sys
from datetime import date, datetime, timedelta

WEEK_SECONDS = 7 * 86400
DAY_START_HOUR = 5
# 결과 파일이 없을 때 어제로부터 며칠 전부터 셀지 (Claude Code 대화 기록 기본 보존 기간)
FRESH_START_DAYS = 30


def expand(path):
    """`~/...` 는 홈 폴더로, 상대 경로는 홈 기준으로 펼친다 (lib/voto-config.ts 와 같은 규칙)."""
    path = os.path.expanduser(path)
    return path if os.path.isabs(path) else os.path.join(os.path.expanduser("~"), path)


def load_config():
    path = expand(os.environ.get("VOTO_CONFIG") or "~/.config/voto/config.json")
    try:
        with open(path) as f:
            cfg = json.load(f)
    except (OSError, json.JSONDecodeError) as e:
        sys.exit(f"Voto 설정을 읽지 못했어요: {path} ({e})")
    vault = cfg.get("vault")
    if not isinstance(vault, str) or not vault.strip():
        sys.exit(f"Voto 설정에 기록 폴더(vault)가 없어요: {path}")
    vault = expand(vault.strip())
    if not os.path.isdir(vault):
        sys.exit(f"기록 폴더가 없어요: {vault}")
    dirs = [d for d in cfg.get("claudeConfigDirs") or [] if isinstance(d, str) and d.strip()] or ["~/.claude"]
    dirs = list(dict.fromkeys(expand(d) for d in dirs))
    return vault, dirs


VAULT, CLAUDE_DIRS = load_config()
OUT = os.path.join(VAULT, "token-usage.json")
# 대화 기록이 쌓이는 config dir 들 (CLAUDE_CONFIG_DIR 마다 따로 쌓인다)
ROOTS = [os.path.join(d, "projects") for d in CLAUDE_DIRS]
# 상태 줄 래퍼(scripts/rate-limit-tap.mjs)가 쌓는 주간 사용률 기록 — 있는 것만 모아 읽는다
RATE_LOGS = [p for p in (os.path.join(d, "rate-limit-log.jsonl") for d in CLAUDE_DIRS) if os.path.exists(p)]

# USD / 1M tokens: (input, output, cache read). claude-api 스킬 가격표(2026-09-25) 기준.
# cache write 는 input 의 1.25배(5분 TTL) / 2배(1시간 TTL), fast mode 는 전부 2배.
PRICES = {
    "claude-fable-5-1":  (10.0, 50.0, 0.25),
    "claude-fable-5":    (10.0, 50.0, 1.00),
    "claude-opus-5-5":   (4.0, 20.0, 0.20),
    "claude-opus-5":     (5.0, 25.0, 0.50),
    "claude-opus-4-8":   (5.0, 25.0, 0.50),
    "claude-opus-4-7":   (5.0, 25.0, 0.50),
    "claude-opus-4-6":   (5.0, 25.0, 0.50),
    "claude-sonnet-5-5": (2.0, 10.0, 0.20),
    "claude-sonnet-5":   (2.0, 10.0, 0.20),
    "claude-sonnet-4-6": (3.0, 15.0, 0.30),
    "claude-haiku-4-5":  (1.0, 5.0, 0.10),
}


def normalize_model(model):
    """날짜 접미사(-20251001)를 떼어 가격표 키로 맞춘다. 모르는 모델은 그대로 둔다."""
    for key in sorted(PRICES, key=len, reverse=True):
        if model.startswith(key):
            return key
    return model


def logical_day(ts):
    local = datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone()
    return (local - timedelta(hours=DAY_START_HOUR)).date()


def load_messages(wanted):
    """wanted 날짜에 속한 응답만 message.id 로 중복 제거해 돌려준다.
    한 응답이 content block 마다 한 줄씩 기록되고 스트리밍 중간값이 섞이므로 필드별 최댓값을 쓴다."""
    msgs = {}
    for root in ROOTS:
        for path in glob.glob(root + "/**/*.jsonl", recursive=True):
            with open(path, errors="ignore") as f:
                for line in f:
                    if '"usage"' not in line:
                        continue
                    try:
                        d = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    m = d.get("message")
                    if not isinstance(m, dict) or not m.get("usage") or m.get("model") in (None, "<synthetic>"):
                        continue
                    day = logical_day(d["timestamp"])
                    if day not in wanted:
                        continue
                    u = m["usage"]
                    cc = u.get("cache_creation") or {}
                    rec = {
                        "day": day,
                        "model": normalize_model(m["model"]),
                        "fast": u.get("speed") == "fast",
                        "input": u.get("input_tokens", 0),
                        "output": u.get("output_tokens", 0),
                        "cacheRead": u.get("cache_read_input_tokens", 0),
                        # cache_creation 내역이 없으면 총량을 5분 TTL 로 본다
                        "cw5m": cc.get("ephemeral_5m_input_tokens", 0) if cc else u.get("cache_creation_input_tokens", 0),
                        "cw1h": cc.get("ephemeral_1h_input_tokens", 0),
                    }
                    key = m.get("id") or (d.get("requestId"), d["timestamp"])
                    prev = msgs.get(key)
                    if prev:
                        for k in ("input", "output", "cacheRead", "cw5m", "cw1h"):
                            prev[k] = max(prev[k], rec[k])
                    else:
                        msgs[key] = rec
    return msgs.values()


def cost(rec):
    p = PRICES.get(rec["model"])
    if not p:
        return 0.0
    inp, out, cr = p
    usd = (rec["input"] * inp + rec["output"] * out + rec["cacheRead"] * cr
           + rec["cw5m"] * inp * 1.25 + rec["cw1h"] * inp * 2.0) / 1e6
    return usd * (2 if rec["fast"] else 1)


def aggregate(wanted):
    log = load_rate_log()
    days = {d: collections.defaultdict(collections.Counter) for d in wanted}
    for rec in load_messages(wanted):
        t = days[rec["day"]][rec["model"]]
        t["calls"] += 1
        t["input"] += rec["input"]
        t["cacheWrite"] += rec["cw5m"] + rec["cw1h"]
        t["cacheRead"] += rec["cacheRead"]
        t["output"] += rec["output"]
        t["usd"] += cost(rec)
    out = {}
    for d, models in days.items():
        out[d.isoformat()] = {
            "models": {
                name: {**{k: int(v) for k, v in t.items() if k != "usd"}, "usd": round(t["usd"], 4)}
                for name, t in sorted(models.items(), key=lambda kv: -kv[1]["usd"])
            }
        }
        weekly = weekly_share(d, log)
        if weekly is not None:
            out[d.isoformat()]["weekly"] = weekly
    return out


def load_rate_log():
    """[(t_ms, pct, resets_s)] 시각순. 없으면 빈 목록. 설정 폴더가 여럿이면 기록을 합친다
    — 한 창 안의 사용률은 줄지 않으므로 weekly_share 가 누적 최댓값으로 읽어 섞여도 괜찮다."""
    rows = []
    for log_path in RATE_LOGS:
        with open(log_path) as f:
            for line in f:
                try:
                    r = json.loads(line)
                    rows.append((r["t"], float(r["pct"]), int(r["resets"])))
                except (json.JSONDecodeError, KeyError, TypeError, ValueError):
                    continue
    return sorted(rows)


def day_bounds_ms(d):
    start = datetime(d.year, d.month, d.day, DAY_START_HOUR).astimezone()
    return int(start.timestamp() * 1000), int((start + timedelta(days=1)).timestamp() * 1000)


def weekly_share(d, log):
    """그날(새벽 5시 ~ 다음 날 5시) 주간 한도의 몇 %를 썼는지. 기록이 그날 이후에 시작했으면 None.

    주간 창(resets 가 같은 기록 묶음)마다 '그날 끝 값 - 그날 시작 값' 을 더한다. 한 창 안의 사용률은
    줄지 않으므로 누적 최댓값으로 읽어 낡은 값을 걸러 낸다. 하루 중간에 창이 바뀌면 두 창의 몫을 더한다.
    시작 값을 모르면(그 창의 기록이 그날 처음 나왔으면) 창이 그날 열렸을 때만 0, 아니면 그날 첫 기록을
    시작 값으로 쓰고 partial 로 표시한다 — 기록을 켠 첫날이 그렇다.
    """
    a, b = day_bounds_ms(d)
    if not log or log[0][0] >= b:
        return None
    windows = collections.defaultdict(list)
    for t, pct, resets in log:
        windows[resets].append((t, pct))
    total, partial = 0.0, log[0][0] >= a
    for resets, rows in windows.items():
        opened = (resets - WEEK_SECONDS) * 1000
        if opened >= b or resets * 1000 <= a:
            continue
        before = [p for t, p in rows if t < a]
        until_end = [p for t, p in rows if t < b]
        if not until_end:
            continue
        if before:
            start = max(before)
        elif opened >= a:
            start = 0.0
        else:
            start = next(p for t, p in rows if t >= a)
            partial = True
        total += max(until_end) - start
    return {"pct": round(total, 1), "partial": partial}


def load(yesterday):
    if os.path.exists(OUT):
        with open(OUT) as f:
            data = json.load(f)
        data.setdefault("days", {})
        if not data.get("start"):
            data["start"] = min(data["days"], default=(yesterday - timedelta(days=FRESH_START_DAYS - 1)).isoformat())
        return data
    # 처음 돌리는 컴퓨터 — 대화 기록이 남아 있을 만한 최근 30일부터 센다.
    return {"start": (yesterday - timedelta(days=FRESH_START_DAYS - 1)).isoformat(), "days": {}}


def save(data):
    data["days"] = dict(sorted(data["days"].items()))
    with open(OUT, "w") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def report(data):
    print(f"{'날짜':<10} {'신규 토큰':>12} {'캐시읽기':>14} {'USD':>9}")
    for d, rec in data["days"].items():
        ms = rec["models"].values()
        new = sum(m["input"] + m["cacheWrite"] + m["output"] for m in ms)
        print(f"{d:<10} {new:>12,} {sum(m['cacheRead'] for m in ms):>14,} {sum(m['usd'] for m in ms):>9,.2f}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--recompute", nargs="+", metavar="YYYY-MM-DD", help="이 날들을 다시 계산해 덮는다")
    ap.add_argument("--report", action="store_true", help="쌓인 기록을 표로 본다")
    args = ap.parse_args()

    yesterday = (datetime.now() - timedelta(hours=DAY_START_HOUR)).date() - timedelta(days=1)
    data = load(yesterday)
    if args.report:
        report(data)
        return

    start = date.fromisoformat(data["start"])
    if args.recompute:
        wanted = {date.fromisoformat(s) for s in args.recompute}
    else:
        span = (yesterday - start).days + 1
        wanted = {start + timedelta(days=i) for i in range(max(span, 0))} - {
            date.fromisoformat(s) for s in data["days"]
        }
    if not wanted:
        print("새로 계산할 날이 없어요.")
        return

    data["days"].update(aggregate(wanted))
    save(data)
    for d in sorted(wanted):
        ms = data["days"][d.isoformat()]["models"].values()
        print(f"{d}  ${sum(m['usd'] for m in ms):,.2f}")


if __name__ == "__main__":
    main()
