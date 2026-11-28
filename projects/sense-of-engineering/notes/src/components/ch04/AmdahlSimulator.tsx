import React, { useState } from "react";
import styles from "./styles.module.css";

// 2.2절 측정값 (썸네일 워커, 원래 코드 + 스레드 N개). 직렬 3.05s 대비 배수
const MEASURED: Record<number, number> = { 2: 1.6, 4: 2.2, 8: 2.8, 15: 3.1 };
const MEASURED_S = Math.round((0.76 / 3.05) * 100); // 워터마크(GIL) 구간 ≈ 25%

const speedup = (s: number, n: number) => 1 / (s + (1 - s) / n);

function Curve({ s, n }: { s: number; n: number }) {
  const W = 560, H = 200, P = { l: 36, r: 12, t: 12, b: 28 };
  const maxN = 64;
  const maxY = Math.min(Math.max(1 / Math.max(s, 1e-9), 4) * 1.1, 70);
  const x = (v: number) => P.l + ((v - 1) / (maxN - 1)) * (W - P.l - P.r);
  const y = (v: number) => H - P.b - ((v - 1) / (maxY - 1)) * (H - P.t - P.b);
  const pts = Array.from({ length: maxN }, (_, i) => i + 1)
    .map((k) => x(k) + "," + y(Math.min(speedup(s, k), maxY)))
    .join(" ");
  const ceiling = s > 0 ? 1 / s : Infinity;
  const showMeasured = Math.round(s * 100) === MEASURED_S;
  return (
    <svg className={styles.svg} viewBox={"0 0 " + W + " " + H} role="img"
      aria-label="워커 수에 따른 예측 속도 향상 곡선">
      <line x1={P.l} y1={H - P.b} x2={W - P.r} y2={H - P.b} stroke="var(--ifm-color-emphasis-400)" />
      <line x1={P.l} y1={P.t} x2={P.l} y2={H - P.b} stroke="var(--ifm-color-emphasis-400)" />
      {[1, 16, 32, 48, 64].map((t) => (
        <text key={t} x={x(t)} y={H - 8} fontSize="11" textAnchor="middle" fill="var(--ifm-color-emphasis-700)">{t}</text>
      ))}
      <text x={W - P.r} y={H - P.b - 6} fontSize="11" textAnchor="end" fill="var(--ifm-color-emphasis-700)">워커 수 N</text>
      {ceiling <= maxY && (
        <g>
          <line x1={P.l} x2={W - P.r} y1={y(ceiling)} y2={y(ceiling)} stroke="var(--ifm-color-danger)" strokeDasharray="4 4" />
          <text x={P.l + 4} y={y(ceiling) - 4} fontSize="11" fill="var(--ifm-color-danger)">천장 {ceiling.toFixed(1)}배</text>
        </g>
      )}
      <polyline points={pts} fill="none" stroke="var(--ifm-color-primary)" strokeWidth="2.5" />
      <circle cx={x(n)} cy={y(Math.min(speedup(s, n), maxY))} r="5" fill="var(--ifm-color-primary)" />
      {showMeasured && Object.entries(MEASURED).map(([k, v]) => (
        <g key={k}>
          <circle cx={x(+k)} cy={y(v)} r="4" fill="none" stroke="var(--ifm-font-color-base)" strokeWidth="1.5" />
        </g>
      ))}
    </svg>
  );
}

export default function AmdahlSimulator() {
  const [sPct, setSPct] = useState(MEASURED_S);
  const [n, setN] = useState(15);
  const s = sPct / 100;
  const sp = speedup(s, n);
  const serialW = s * 100;
  const parallelW = ((1 - s) / n) * 100;
  const showMeasured = sPct === MEASURED_S;

  return (
    <div className={styles.box}>
      <div className={styles.title}>Amdahl 시뮬레이터</div>
      <div className={styles.row}>
        <label className={styles.control}>
          직렬 구간 s
          <input type="range" min={0} max={100} value={sPct} onChange={(e) => setSPct(+e.target.value)} />
          <span className={styles.mono}>{sPct}%</span>
        </label>
        <label className={styles.control}>
          워커 수 N
          <input type="range" min={1} max={64} value={n} onChange={(e) => setN(+e.target.value)} />
          <span className={styles.mono}>{n}</span>
        </label>
        <button className={styles.btn} onClick={() => { setSPct(MEASURED_S); setN(15); }}>
          썸네일 워커로 되돌리기
        </button>
      </div>

      <div className={styles.row}>
        <span className={styles.big}>{sp.toFixed(1)}배</span>
        <span className={styles.muted}>
          천장(N→∞) {s > 0 ? (1 / s).toFixed(1) + "배" : "없음"}
        </span>
      </div>

      <div className={styles.row}>
        <span className={styles.barLabel}>워커 1개</span>
        <div className={styles.barTrack}>
          <div className={styles.barSerial} style={{ width: serialW + "%" }} />
          <div className={styles.barParallel} style={{ left: serialW + "%", width: 100 - serialW + "%" }} />
        </div>
      </div>
      <div className={styles.row}>
        <span className={styles.barLabel}>워커 {n}개</span>
        <div className={styles.barTrack}>
          <div className={styles.barSerial} style={{ width: serialW + "%" }} />
          <div className={styles.barParallel} style={{ left: serialW + "%", width: parallelW + "%" }} />
        </div>
      </div>
      <div className={styles.muted}>
        <span className={styles.legend} style={{ background: "var(--ifm-color-danger)" }} />직렬 구간: 워커를 늘려도 그대로
        {"  "}
        <span className={styles.legend} style={{ background: "var(--ifm-color-primary)", marginLeft: 12 }} />병렬 구간: 1/N로 줄어든다
      </div>

      <Curve s={s} n={n} />

      <table className={styles.table}>
        <thead>
          <tr><th>N</th><th>예측</th>{showMeasured && <th>측정 (2.2절)</th>}</tr>
        </thead>
        <tbody>
          {[2, 4, 8, 15].map((k) => (
            <tr key={k}>
              <td>{k}</td>
              <td>{speedup(s, k).toFixed(1)}배</td>
              {showMeasured && <td>{MEASURED[k]}배</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {showMeasured && <div className={styles.muted}>그래프의 빈 원은 실제로 잰 값이다.</div>}
    </div>
  );
}
