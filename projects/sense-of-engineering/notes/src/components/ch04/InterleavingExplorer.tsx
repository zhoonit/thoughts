import React, { useMemo, useState } from "react";
import styles from "./styles.module.css";

type Who = "A" | "B";
type Local = { seen?: number; ok?: boolean; retry?: boolean };
type Shared = { balance: number };
type Step = { label: string; run: (s: Shared, me: Local) => void };
type Variant = { key: string; name: string; note: string; steps: Step[] };

const AMOUNT = 7000;
const START = 10000;

export const VARIANTS: Record<string, Variant> = {
  preemptive: {
    key: "preemptive",
    name: "스레드 (어디서든 끊긴다)",
    note: "걸음 사이마다 악마가 끼어들 수 있다.",
    steps: [
      { label: "seen = balance", run: (s, me) => { me.seen = s.balance; } },
      { label: "ok = seen >= 7000", run: (s, me) => { me.ok = (me.seen ?? 0) >= AMOUNT; } },
      { label: "if ok: balance = seen - 7000", run: (s, me) => { if (me.ok) s.balance = (me.seen ?? 0) - AMOUNT; } },
    ],
  },
  awaitMiddle: {
    key: "awaitMiddle",
    name: "async: 확인과 깎기 사이에 await",
    note: "악마는 await 에서만 끼어든다. 한 칸 = await 와 await 사이.",
    steps: [
      { label: "seen = balance\nok = seen >= 7000\nawait audit.log()", run: (s, me) => { me.seen = s.balance; me.ok = me.seen >= AMOUNT; } },
      { label: "if ok: balance = seen - 7000", run: (s, me) => { if (me.ok) s.balance = (me.seen ?? 0) - AMOUNT; } },
    ],
  },
  awaitAfter: {
    key: "awaitAfter",
    name: "async: 깎은 뒤에 await",
    note: "읽기부터 쓰기까지 사이에 await 가 없다.",
    steps: [
      { label: "seen = balance\nok = seen >= 7000\nif ok: balance = seen - 7000\nawait audit.log()", run: (s, me) => { me.seen = s.balance; me.ok = me.seen >= AMOUNT; if (me.ok) s.balance = me.seen - AMOUNT; } },
      { label: "(로그 끝)", run: () => {} },
    ],
  },
  cas: {
    key: "cas",
    name: "스레드 + CAS",
    note: "쓸 때 \"내가 읽은 값이 아직 그대로인가\"를 함께 확인한다. 비교와 교체는 한 걸음이다.",
    steps: [
      { label: "seen = balance", run: (s, me) => { me.seen = s.balance; } },
      { label: "ok = seen >= 7000", run: (s, me) => { me.ok = (me.seen ?? 0) >= AMOUNT; } },
      {
        label: "if ok: CAS(balance, seen → seen - 7000)\n      실패하면 재시도",
        run: (s, me) => {
          if (!me.ok) return;
          if (s.balance === me.seen) s.balance = me.seen - AMOUNT;
          else { me.ok = false; me.retry = true; }
        },
      },
    ],
  },
};

function simulate(order: Who[], steps: Step[]) {
  const shared: Shared = { balance: START };
  const local: Record<Who, Local> = { A: {}, B: {} };
  const pc: Record<Who, number> = { A: 0, B: 0 };
  for (const w of order) steps[pc[w]++].run(shared, local[w]);
  return { shared, local, pc };
}

function allOrders(n: number): Who[][] {
  const out: Who[][] = [];
  const go = (a: number, b: number, acc: Who[]) => {
    if (a === 0 && b === 0) return out.push(acc);
    if (a > 0) go(a - 1, b, [...acc, "A"]);
    if (b > 0) go(a, b - 1, [...acc, "B"]);
  };
  go(n, n, []);
  return out;
}

type Verdict = "bad" | "ok" | "retry";
function judge(local: Record<Who, Local>): Verdict {
  if (local.A.ok && local.B.ok) return "bad";
  if (local.A.retry || local.B.retry) return "retry";
  return "ok";
}
const VERDICT_TEXT: Record<Verdict, string> = {
  bad: "❌ 둘 다 출금 성공: 14,000원이 나갔다",
  ok: "✅ 한 명만 성공. 잔고를 지켰다",
  retry: "⚠️ 잔고는 지켰다. 대신 한쪽이 재시도해야 한다",
};
const fmt = (n: number) => n.toLocaleString("ko-KR");

export default function InterleavingExplorer({ variants = ["preemptive"] }: { variants?: string[] }) {
  const [vk, setVk] = useState(variants[0]);
  const v = VARIANTS[vk];
  const [order, setOrder] = useState<Who[]>([]);
  const [showAll, setShowAll] = useState(false);
  const n = v.steps.length;
  const { shared, local, pc } = simulate(order, v.steps);
  const finished = pc.A === n && pc.B === n;

  const summary = useMemo(() => {
    const orders = allOrders(n).map((o) => ({ o, verdict: judge(simulate(o, v.steps).local) }));
    const count = (k: Verdict) => orders.filter((x) => x.verdict === k).length;
    return { orders, bad: count("bad"), retry: count("retry") };
  }, [vk]);

  const switchTo = (k: string) => { setVk(k); setOrder([]); setShowAll(false); };
  const step = (w: Who) => setOrder([...order, w]);

  const lane = (w: Who) => (
    <div className={styles.lane}>
      <div className={styles.laneHead}>
        <span>작업 {w}: 7,000원 출금</span>
        <button className={styles.btnPrimary} disabled={pc[w] >= n} onClick={() => step(w)}>
          {w} 한 걸음 ▶
        </button>
      </div>
      {v.steps.map((s, i) => (
        <div key={i} className={i < pc[w] ? styles.stepDone : i === pc[w] ? styles.stepNext : styles.step}>
          {s.label}
        </div>
      ))}
      <div className={styles.locals}>
        seen={local[w].seen === undefined ? "?" : fmt(local[w].seen!)} · ok={local[w].ok === undefined ? "?" : String(local[w].ok)}
        {local[w].retry ? " · 재시도 필요" : ""}
      </div>
    </div>
  );

  return (
    <div className={styles.box}>
      <div className={styles.title}>악마 스케줄러: 당신이 악마다</div>
      {variants.length > 1 && (
        <div className={styles.tabs}>
          {variants.map((k) => (
            <button key={k} className={k === vk ? styles.tabActive : styles.btn} onClick={() => switchTo(k)}>
              {VARIANTS[k].name}
            </button>
          ))}
        </div>
      )}
      <div className={styles.muted} style={{ marginBottom: "0.6rem" }}>
        {v.note} A와 B 중 누구를 먼저 한 걸음 보낼지 골라 잔고를 깨 보자.
      </div>

      <div className={styles.lanes}>
        {lane("A")}
        <div className={styles.shared}>
          <span className={styles.muted}>공유 잔고</span>
          <span className={styles.big} style={{ color: shared.balance < START - AMOUNT ? "var(--ifm-color-danger)" : undefined }}>
            {fmt(shared.balance)}
          </span>
          <span className={styles.muted}>시작 {fmt(START)}</span>
        </div>
        {lane("B")}
      </div>

      <div className={styles.row}>
        <span className={styles.muted}>실행 순서</span>
        <div className={styles.timeline}>
          {order.length === 0 && <span className={styles.muted}>(아직 없음)</span>}
          {order.map((w, i) => (
            <span key={i} className={w === "A" ? styles.chipA : styles.chipB}>{w}</span>
          ))}
        </div>
        <button className={styles.btn} disabled={!order.length} onClick={() => setOrder(order.slice(0, -1))}>되돌리기</button>
        <button className={styles.btn} disabled={!order.length} onClick={() => setOrder([])}>처음부터</button>
      </div>
      {finished && (
        <div className={judge(local) === "bad" ? styles.verdictBad : judge(local) === "retry" ? styles.verdictRetry : styles.verdictOk}>
          {VERDICT_TEXT[judge(local)]} (잔고 {fmt(shared.balance)}원)
        </div>
      )}

      <div className={styles.divider} />
      <div className={styles.row}>
        <button className={styles.btn} onClick={() => setShowAll(!showAll)}>
          {showAll ? "전수조사 접기" : "악마의 전수조사: 가능한 모든 순서 돌려 보기"}
        </button>
        {showAll && (
          <span>
            {summary.orders.length}개 순서 중 <span className={styles.verdictBad}>{summary.bad}개가 잔고를 깬다</span>
            {summary.retry > 0 && <>, <span className={styles.verdictRetry}>{summary.retry}개는 재시도</span></>}
          </span>
        )}
      </div>
      {showAll && (
        <>
          <div className={styles.grid}>
            {summary.orders.map(({ o, verdict }, i) => (
              <button
                key={i}
                title="눌러서 이 순서를 위에서 재생"
                className={verdict === "bad" ? styles.chipBad : verdict === "retry" ? styles.chipRetry : styles.chipOk}
                onClick={() => setOrder(o)}
              >
                {o.join("")}
              </button>
            ))}
          </div>
          <div className={styles.muted} style={{ marginTop: "0.4rem" }}>
            순서를 누르면 위에서 그 순서 그대로 재생된다.
          </div>
        </>
      )}
    </div>
  );
}
