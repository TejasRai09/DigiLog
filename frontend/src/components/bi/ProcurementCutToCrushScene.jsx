import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Info, Maximize2, Minimize2 } from "lucide-react";
import { decimalHoursToHhMm } from "../../utils/formatHours";

/* ==================================================================
   Cut to Crush Process KPIs — 2D process map.
   Fixed 1800 x 960 canvas, scaled to fit the host. Live cane data.
   ================================================================== */

const CANVAS_W = 1960;
/** Banner removed — shift scene up and shorten canvas so less empty space under the filter bar. */
const CONTENT_SHIFT_Y = 78;
const CANVAS_H = 960 - CONTENT_SHIFT_Y;

function cellStr(value) {
  if (value == null || value === "" || value === "-") return "";
  if (typeof value === "number" && Number.isFinite(value)) {
    return Number.isInteger(value)
      ? value.toLocaleString("en-IN")
      : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  }
  return String(value);
}

function hrs(value) {
  return decimalHoursToHhMm(value);
}

function intFmt(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("en-IN");
}

const MODE_ORDER = ["18 QCART", "36 QTROLLY", "45 QTROLLY", "63 QTROLLY", "99 QTROLLY", "99 QTRUCK"];

function modeRank(mode) {
  const key = String(mode || "").trim().toUpperCase();
  const index = MODE_ORDER.indexOf(key);
  return index === -1 ? MODE_ORDER.length : index;
}

function splitTable(rows, columns, fields) {
  const list = Array.isArray(rows) ? rows : [];
  const body = list
    .filter((r) => r.mode !== "Total")
    .slice()
    .sort((a, b) => modeRank(a.mode) - modeRank(b.mode) || String(a.mode).localeCompare(String(b.mode)));
  const totalRow = list.find((r) => r.mode === "Total");
  return {
    columns,
    rows: body.map((r) => fields.map((f) => cellStr(r[f]))),
    total: totalRow
      ? fields.map((f) => cellStr(totalRow[f]))
      : [columns[0] === "Mode" ? "Total" : columns[0], ...fields.slice(1).map(() => "")],
  };
}

function pct(delta) {
  return delta > 0 ? `+${delta.toFixed(1)}%` : `${delta.toFixed(1)}%`;
}

const KEYFRAMES = `
  @import url("https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap");
  @keyframes c2c-drive-trolley{from{left:-88px}to{left:100%}}
  @keyframes c2c-weigh{0%{transform:translateX(-220px);opacity:1}20%,35%{transform:translateX(112px);opacity:1}50%{transform:translateX(390px);opacity:1}50.1%,100%{transform:translateX(-220px);opacity:0}}
  @keyframes c2c-weigh-out{0%{transform:translateX(390px);opacity:1}15%,35%{transform:translateX(133px);opacity:1}55%{transform:translateX(-220px);opacity:1}55.1%,100%{transform:translateX(390px);opacity:0}}
  @keyframes c2c-boom{0%,64%{transform:rotate(0deg)}72%,94%{transform:rotate(-82deg)}100%{transform:rotate(0deg)}}
  @keyframes c2c-boom-out{0%,64%{transform:rotate(0deg)}72%,94%{transform:rotate(82deg)}100%{transform:rotate(0deg)}}
  @keyframes c2c-stop-light{0%,66%{fill:#e03a2c}67%,96%{fill:#3a4a41}100%{fill:#e03a2c}}
  @keyframes c2c-go-light{0%,66%{fill:#3a4a41}67%,96%{fill:#4cd06a}100%{fill:#3a4a41}}
  @keyframes c2c-belt{from{transform:translateY(0)}to{transform:translateY(112px)}}
  @keyframes c2c-spin{to{transform:rotate(360deg)}}
  @keyframes c2c-spin-back{to{transform:rotate(-360deg)}}
  @keyframes c2c-down-weigh{0%{transform:translateY(-60px);opacity:1}18%,35%{transform:translateY(118px);opacity:1}56%{transform:translateY(370px);opacity:1}56.1%,100%{transform:translateY(-60px);opacity:0}}
  @keyframes c2c-up-weigh{0%{transform:translateY(370px);opacity:1}22%,35%{transform:translateY(118px);opacity:1}51%{transform:translateY(-60px);opacity:1}51.1%,100%{transform:translateY(370px);opacity:0}}
  @keyframes c2c-center-exit{0%{offset-distance:0%;opacity:1}26%,36%{offset-distance:800px;opacity:1}51%{offset-distance:100%;opacity:1}51.1%,100%{offset-distance:0%;opacity:0}}
`;

/* Center -> down the left road -> right along the bottom road, pause at Gate 2 on the center boundary, then into the yard. */
const CENTER_EXIT_PATH = {
  offsetPath: "path('M99 680 V842 Q99 862 119 862 H976')",
  offsetRotate: "0deg",
};

const TONES = {
  good: "bg-[#ddf2e2] text-[#176434]",
  bad: "bg-[#fde4e1] text-[#a3231a]",
};

const TH =
  "box-content h-[42px] whitespace-pre-line border-b-2 border-[#2f7d4a] px-2 py-0 text-right text-[11.5px] font-bold leading-[1.25] text-[#55675c] first:text-left first:whitespace-nowrap";
const ROW = "even:bg-[#f3f7ec]";
const CELL = "box-content h-[26px] whitespace-nowrap px-2 py-0 text-right text-[13px] first:text-left";
const TD = `${CELL} font-semibold text-[#1c3327]`;
const TD_ALERT = `${CELL} font-extrabold text-[#c0271c]`;
const TF =
  "box-content h-[30px] whitespace-nowrap border-t-2 border-[#c7851b] bg-[#fdf5e2] px-2 py-0 text-right text-[13px] font-extrabold text-[#1c3327] first:text-left";

const CARD = "bg-[#ffffff] border border-[#dde5cf] rounded-[14px] shadow-[0_8px_22px_rgba(18,55,42,0.09)]";

/** Green when the move is good for the plant: lower times, more trips. */
function Change({ delta, compareLabel, priorValue, upIsGood = false, suffix = "", className = "" }) {
  if (delta == null || !Number.isFinite(delta) || !compareLabel) return null;
  const good = upIsGood ? delta >= 0 : delta <= 0;
  const tip =
    priorValue != null && priorValue !== ""
      ? `${compareLabel}: ${priorValue}`
      : undefined;
  return (
    <span title={tip} className={`${className} ${good ? TONES.good : TONES.bad}`}>
      {pct(delta)}
      {suffix}
    </span>
  );
}

function InfoTip({ text, title, lines, align = "right", className = "" }) {
  const anchorRef = useRef(null);
  const [active, setActive] = useState(false);
  const [pos, setPos] = useState(null);
  const aria = title
    ? [title, ...(Array.isArray(lines) ? lines : [])].filter(Boolean).join(". ")
    : text;

  const updatePos = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tipW = Math.min(380, window.innerWidth - 24);
    const spaceAbove = rect.top;
    const placeBelow = spaceAbove < 100;
    let left;
    if (align === "left") left = Math.max(12, rect.left);
    else if (align === "center") left = Math.min(Math.max(12, rect.left + rect.width / 2 - tipW / 2), window.innerWidth - tipW - 12);
    else left = Math.min(rect.right, window.innerWidth - 12) - tipW;
    left = Math.max(12, Math.min(left, window.innerWidth - tipW - 12));
    setPos({
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      left,
      placeBelow,
      tipW,
    });
  }, [align]);

  useEffect(() => {
    if (!active) {
      setPos(null);
      return undefined;
    }
    updatePos();
    window.addEventListener("scroll", updatePos, true);
    window.addEventListener("resize", updatePos);
    return () => {
      window.removeEventListener("scroll", updatePos, true);
      window.removeEventListener("resize", updatePos);
    };
  }, [active, updatePos]);

  const tip = active && pos && createPortal(
    <span
      role="tooltip"
      className="pointer-events-none fixed rounded-[10px] bg-[#12372a] px-[14px] py-[9px] text-left text-[#ffffff] shadow-[0_10px_24px_rgba(18,55,42,0.28)]"
      style={{
        zIndex: 9999,
        top: pos.top,
        left: pos.left,
        width: "max-content",
        maxWidth: pos.tipW,
        transform: pos.placeBelow ? "none" : "translateY(-100%)",
      }}
    >
      {title ? (
        <span className="flex flex-col gap-[6px]">
          <span className="text-[16px] font-extrabold leading-[1.3]">{title}</span>
          {Array.isArray(lines) && lines.length > 0 && (
            <span className="flex flex-col gap-[3px] text-[13px] font-semibold leading-[1.35] text-[#d7e6db]">
              {lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
      </span>
          )}
        </span>
      ) : (
        <span className="whitespace-pre-line text-[16px] font-bold leading-[1.35]">{text}</span>
      )}
    </span>,
    document.body,
  );

  return (
    <span
      ref={anchorRef}
      tabIndex={0}
      aria-label={aria}
      className={`inline-flex cursor-help items-center text-[#2f7d4a] outline-none hover:text-[#12372a] focus:text-[#12372a] ${className}`}
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
    >
      <Info className="h-[15px] w-[15px]" strokeWidth={2.4} />
      {tip}
    </span>
  );
}

function DataTable({ data, alertCol, alertAbove, colTooltips }) {
  const { columns, rows, total } = data;
  const isAlert = (v, i) =>
    alertAbove != null && i === alertCol && parseFloat(String(v).replace(/,/g, "")) > alertAbove;
  return (
    <table className="w-full border-collapse tabular-nums">
      <thead>
        <tr>
          {columns.map((c, i) => {
            const tip = colTooltips?.[i];
            return (
              <th key={`${c}-${i}`} className={TH}>
                {tip ? (
                  <span className="inline-flex items-end justify-end gap-[4px]">
                    <span>{c}</span>
                    <InfoTip text={tip} className="pb-[1px]" />
                  </span>
                ) : (
                  c
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
      {rows.length === 0 ? (
          <tr>
            <td colSpan={columns.length} className={`${CELL} font-semibold text-[#55675c]`}>
          No data for selected range
            </td>
          </tr>
        ) : (
          rows.map((r, ri) => (
            <tr key={ri} className={ROW}>
              {r.map((v, i) => (
                <td key={i} className={isAlert(v, i) ? TD_ALERT : TD}>{v}</td>
              ))}
            </tr>
          ))
        )}
      </tbody>
      <tfoot>
        <tr>
          {total.map((v, i) => (
            <td key={i} className={TF}>{v}</td>
          ))}
        </tr>
      </tfoot>
    </table>
  );
}

const Clock = ({ size, color }) => (
  <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);

function Symbols({ id }) {
  return (
    <svg aria-hidden="true" width="0" height="0" className="absolute">
      <defs>
        <symbol id={id("cane")} viewBox="0 0 40 100">
          <path d="M20 100 L19 34" stroke="#6f9a2f" strokeWidth="5" fill="none" />
          <path d="M17 84 H23 M17 68 H23 M16 52 H23" stroke="#3f6420" strokeWidth="2" />
          <path d="M19 38 C12 22 6 18 1 20 C9 24 13 32 18 46 Z" fill="#3f8f45" />
          <path d="M20 36 C26 18 33 12 39 14 C30 19 26 30 21 46 Z" fill="#57a64b" />
          <path d="M19 40 C17 22 18 8 23 0 C25 14 23 28 21 40 Z" fill="#8bc34a" />
        </symbol>
        <symbol id={id("lorry")} viewBox="0 0 150 64">
          <path d="M4 22 C14 4 34 10 48 6 C66 2 84 10 104 8 L106 26 H4 Z" fill="#7da53a" />
          <path d="M10 20 L98 9 M8 14 L72 22 M30 8 L102 19" stroke="#4d7524" strokeWidth="2.5" />
          <rect x="2" y="22" width="106" height="24" rx="3" fill="#8a5a32" />
          <path d="M18 22 V46 M42 22 V46 M66 22 V46 M90 22 V46" stroke="#5f3a20" strokeWidth="3" />
          <path d="M0 46 H146 V51 H0 Z" fill="#24302a" />
          <path d="M112 12 H134 L147 30 V47 H112 Z" fill="#d9962a" />
          <path d="M118 17 H132 L141 30 H118 Z" fill="#d6ebee" />
          <circle cx="22" cy="52" r="11" fill="#24302a" />
          <circle cx="22" cy="52" r="4" fill="#f4ead2" />
          <circle cx="48" cy="52" r="11" fill="#24302a" />
          <circle cx="48" cy="52" r="4" fill="#f4ead2" />
          <circle cx="128" cy="52" r="11" fill="#24302a" />
          <circle cx="128" cy="52" r="4" fill="#f4ead2" />
        </symbol>
        <symbol id={id("lorry-empty")} viewBox="0 0 150 64">
          <rect x="2" y="22" width="106" height="24" rx="3" fill="#8a5a32" />
          <rect x="4" y="22" width="102" height="4" fill="#5f3a20" />
          <path d="M18 22 V46 M42 22 V46 M66 22 V46 M90 22 V46" stroke="#5f3a20" strokeWidth="3" />
          <path d="M0 46 H146 V51 H0 Z" fill="#24302a" />
          <path d="M112 12 H134 L147 30 V47 H112 Z" fill="#d9962a" />
          <path d="M118 17 H132 L141 30 H118 Z" fill="#d6ebee" />
          <circle cx="22" cy="52" r="11" fill="#24302a" />
          <circle cx="22" cy="52" r="4" fill="#f4ead2" />
          <circle cx="48" cy="52" r="11" fill="#24302a" />
          <circle cx="48" cy="52" r="4" fill="#f4ead2" />
          <circle cx="128" cy="52" r="11" fill="#24302a" />
          <circle cx="128" cy="52" r="4" fill="#f4ead2" />
        </symbol>
        <symbol id={id("tractor-top")} viewBox="0 0 52 132">
          <rect x="0" y="40" width="7" height="22" rx="2" fill="#24302a" />
          <rect x="45" y="40" width="7" height="22" rx="2" fill="#24302a" />
          <rect x="5" y="2" width="42" height="68" rx="5" fill="#8a5a32" />
          <rect x="9" y="6" width="34" height="60" rx="3" fill="#b9cf6a" />
          <path d="M14 7 V65 M20 10 V63 M26 6 V66 M32 9 V64 M38 7 V65" stroke="#5f8a2a" strokeWidth="3" />
          <path d="M26 70 V80" stroke="#24302a" strokeWidth="4" />
          <rect x="1" y="80" width="11" height="28" rx="4" fill="#24302a" />
          <rect x="40" y="80" width="11" height="28" rx="4" fill="#24302a" />
          <rect x="12" y="78" width="28" height="30" rx="4" fill="#c8452f" />
          <circle cx="26" cy="90" r="7" fill="#f4ead2" />
          <rect x="17" y="104" width="18" height="26" rx="5" fill="#c8452f" />
          <rect x="9" y="112" width="7" height="16" rx="3" fill="#24302a" />
          <rect x="36" y="112" width="7" height="16" rx="3" fill="#24302a" />
        </symbol>
        <symbol id={id("tractor-top-empty")} viewBox="0 0 52 132">
          <rect x="0" y="40" width="7" height="22" rx="2" fill="#24302a" />
          <rect x="45" y="40" width="7" height="22" rx="2" fill="#24302a" />
          <rect x="5" y="2" width="42" height="68" rx="5" fill="#8a5a32" />
          <rect x="9" y="6" width="34" height="60" rx="3" fill="#b08655" />
          <path d="M9 22 H43 M9 38 H43 M9 54 H43" stroke="#8a5a32" strokeWidth="2" />
          <path d="M26 70 V80" stroke="#24302a" strokeWidth="4" />
          <rect x="1" y="80" width="11" height="28" rx="4" fill="#24302a" />
          <rect x="40" y="80" width="11" height="28" rx="4" fill="#24302a" />
          <rect x="12" y="78" width="28" height="30" rx="4" fill="#c8452f" />
          <circle cx="26" cy="90" r="7" fill="#f4ead2" />
          <rect x="17" y="104" width="18" height="26" rx="5" fill="#c8452f" />
          <rect x="9" y="112" width="7" height="16" rx="3" fill="#24302a" />
          <rect x="36" y="112" width="7" height="16" rx="3" fill="#24302a" />
        </symbol>
        <symbol id={id("farm-tractor")} viewBox="0 0 130 56">
          <rect x="1" y="22" width="52" height="20" rx="3" fill="#8a5a32" />
          <path d="M3 22 L9 10 L46 8 L52 22 Z" fill="#7da53a" />
          <path d="M10 18 L46 12 M9 21 L50 17" stroke="#4d7524" strokeWidth="2" />
          <circle cx="18" cy="45" r="9" fill="#24302a" />
          <circle cx="18" cy="45" r="3" fill="#e7b04a" />
          <circle cx="40" cy="45" r="9" fill="#24302a" />
          <circle cx="40" cy="45" r="3" fill="#e7b04a" />
          <path d="M52 37 H70" stroke="#24302a" strokeWidth="3" />
          <path d="M68 5 H97 V9 H68 Z" fill="#a8321f" />
          <path d="M71 9 V30 M93 9 L97 28" stroke="#24302a" strokeWidth="3" fill="none" />
          <circle cx="82" cy="17" r="5" fill="#8a5a32" />
          <path d="M76 31 C76 20 88 20 88 31 Z" fill="#2f6f9f" />
          <path d="M92 25 H124 Q129 25 129 31 V40 H88 Z" fill="#c8452f" />
          <path d="M112 25 V10" stroke="#24302a" strokeWidth="4" />
          <circle cx="80" cy="39" r="16" fill="#24302a" />
          <circle cx="80" cy="39" r="7" fill="#e7b04a" />
          <circle cx="118" cy="45" r="10" fill="#24302a" />
          <circle cx="118" cy="45" r="4" fill="#e7b04a" />
        </symbol>
        <symbol id={id("farm-tractor-empty")} viewBox="0 0 130 56">
          <rect x="1" y="22" width="52" height="20" rx="3" fill="#8a5a32" />
          <rect x="3" y="22" width="48" height="3" fill="#5f3a20" />
          <circle cx="18" cy="45" r="9" fill="#24302a" />
          <circle cx="18" cy="45" r="3" fill="#e7b04a" />
          <circle cx="40" cy="45" r="9" fill="#24302a" />
          <circle cx="40" cy="45" r="3" fill="#e7b04a" />
          <path d="M52 37 H70" stroke="#24302a" strokeWidth="3" />
          <path d="M68 5 H97 V9 H68 Z" fill="#a8321f" />
          <path d="M71 9 V30 M93 9 L97 28" stroke="#24302a" strokeWidth="3" fill="none" />
          <circle cx="82" cy="17" r="5" fill="#8a5a32" />
          <path d="M76 31 C76 20 88 20 88 31 Z" fill="#2f6f9f" />
          <path d="M92 25 H124 Q129 25 129 31 V40 H88 Z" fill="#c8452f" />
          <path d="M112 25 V10" stroke="#24302a" strokeWidth="4" />
          <circle cx="80" cy="39" r="16" fill="#24302a" />
          <circle cx="80" cy="39" r="7" fill="#e7b04a" />
          <circle cx="118" cy="45" r="10" fill="#24302a" />
          <circle cx="118" cy="45" r="4" fill="#e7b04a" />
        </symbol>
        <symbol id={id("lorry-top")} viewBox="0 0 52 132">
          <rect x="0" y="14" width="7" height="22" rx="2" fill="#24302a" />
          <rect x="45" y="14" width="7" height="22" rx="2" fill="#24302a" />
          <rect x="0" y="40" width="7" height="22" rx="2" fill="#24302a" />
          <rect x="45" y="40" width="7" height="22" rx="2" fill="#24302a" />
          <rect x="3" y="2" width="46" height="90" rx="4" fill="#5f3a20" />
          <rect x="7" y="6" width="38" height="82" rx="3" fill="#a9c45a" />
          <path d="M12 7 V87 M19 10 V84 M26 6 V88 M33 9 V85 M40 7 V87" stroke="#55802a" strokeWidth="3" />
          <path d="M7 28 H45 M7 62 H45" stroke="#6b4424" strokeWidth="3" />
          <rect x="1" y="100" width="6" height="20" rx="2" fill="#24302a" />
          <rect x="45" y="100" width="6" height="20" rx="2" fill="#24302a" />
          <rect x="5" y="95" width="42" height="35" rx="8" fill="#d9962a" />
          <path d="M10 115 H42 L39 124 H13 Z" fill="#d6ebee" />
          <rect x="14" y="100" width="24" height="9" rx="3" fill="#f2b84b" />
        </symbol>
        <symbol id={id("bundle")} viewBox="0 0 52 70">
          <path
            d="M10 4 L22 64 M26 2 L32 66 M42 6 L30 60"
            stroke="#9cc653"
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M12 24 L20 22 M17 46 L25 44 M25 22 L33 21 M28 46 L36 45 M34 24 L42 26"
            stroke="#4d7524"
            strokeWidth="2.5"
          />
        </symbol>
      </defs>
    </svg>
  );
}

function Mover({ box, svg, symbol, viewBox, animation }) {
  return (
    <div className={`absolute overflow-hidden ${box}`}>
      <svg aria-hidden="true" {...svg} viewBox={viewBox} className={`absolute ${animation} motion-reduce:animate-none`}>
        <use href={symbol} width={viewBox.split(" ")[2]} height={viewBox.split(" ")[3]} />
    </svg>
    </div>
  );
}

function Canvas({
  uid,
  farmTable,
  yardTable,
  totalTrips,
  tripsDelta,
  tripsPrior,
  transitDelta,
  transitPrior,
  centerTrips,
  avgCenterWait,
  truckHolding,
  truckHoldDelta,
  truckHoldPrior,
  avgYardWait,
  yardWaitDelta,
  yardWaitPrior,
  avgCenterYardWait,
  centerYardWaitDelta,
  centerYardWaitPrior,
  centerYardVehicles,
  caneHolding,
  caneHoldDelta,
  caneHoldPrior,
  caneHoldingCenter,
  caneHoldCenterDelta,
  caneHoldCenterPrior,
  caneHoldingGate,
  caneHoldGateDelta,
  caneHoldGatePrior,
  gateDonga,
  gateDongaDelta,
  gateDongaPrior,
  centerDonga,
  centerDongaDelta,
  centerDongaPrior,
  compareLabel,
}) {
  const id = (name) => `${uid}-${name}`;
  const ref = (name) => `#${id(name)}`;

  return (
    <div
      className="relative w-[1960px] overflow-hidden bg-transparent text-left text-[16px] leading-[normal] text-[#14291f] [font-family:'Plus_Jakarta_Sans',sans-serif]"
      style={{ height: CANVAS_H }}
    >
      <div className="absolute left-0 w-[1960px]" style={{ top: -CONTENT_SHIFT_Y, height: 960 }}>
      <style>{KEYFRAMES}</style>
      <Symbols id={id} />

      {/* Collection center boundary (drawn under the roads so they run through it) */}
      <div className="absolute left-[24px] top-[430px] box-border h-[520px] w-[700px] rounded-[22px] border border-[#e6d6ac] bg-[#fbf4e1]" />

      {/* Roads */}
      <svg aria-hidden="true" width="1960" height="960" viewBox="0 0 1960 960" className="absolute left-0 top-0">
        <path d="M936 210 H99 M99 680 V872 H936" stroke="#d3bd92" strokeWidth="22" strokeLinejoin="round" fill="none" />
        <path d="M99 210 V680" stroke="#d3bd92" strokeWidth="44" fill="none" />
        <path d="M936 210 H99 M99 722 V872 H936" stroke="#fffaf0" strokeWidth="2" strokeDasharray="8 7" fill="none" />
        <path d="M99 286 V640" stroke="#fffaf0" strokeWidth="2" strokeDasharray="8 7" fill="none" />
      </svg>

      {/* Farm to yard: tractors */}
      <Mover
        box="left-[168px] top-[176px] w-[758px] h-[40px]"
        svg={{ width: 88, height: 38 }}
        symbol={ref("farm-tractor")}
        viewBox="0 0 130 56"
        animation="left-[20px] top-0 animate-[c2c-drive-trolley_7.2s_linear_infinite]"
      />
      <Mover
        box="left-[168px] top-[176px] w-[758px] h-[40px]"
        svg={{ width: 88, height: 38 }}
        symbol={ref("farm-tractor")}
        viewBox="0 0 130 56"
        animation="left-[20px] top-0 animate-[c2c-drive-trolley_7.2s_linear_-3.6s_infinite] motion-reduce:opacity-0"
      />

      {/* Farm <-> center: two lanes, gross & tare weighbridges sit right on the center boundary */}
      <svg
        role="img"
        aria-label="Center weighbridges: tractors from the farm stop for gross weight, tractors going back to the farm stop for tare weight"
        width="156"
        height="366"
        viewBox="0 0 156 366"
        className="absolute left-[24px] top-[286px]"
      >
        <rect x="8" y="120" width="36" height="30" rx="3" fill="#fbf4e1" stroke="#8d7a55" strokeWidth="1.5" />
        <rect x="8" y="120" width="36" height="9" rx="3" fill="#2f7d4a" />
        <text x="26" y="164" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#5a3b05">
          Tare Wt
        </text>
        <rect x="53" y="114" width="22" height="60" fill="#6b7a70" stroke="#24302a" strokeWidth="1.5" />
        <rect x="53" y="114" width="22" height="4" fill="#f2b84b" />
        <rect x="53" y="170" width="22" height="4" fill="#f2b84b" />
        <g className="animate-[c2c-up-weigh_12s_linear_-3s_infinite] motion-reduce:animate-none motion-reduce:[transform:translateY(118px)]">
          <use href={ref("tractor-top-empty")} x="54" y="0" width="20" height="51" transform="rotate(180 64 25.5)" />
        </g>
        <g className="animate-[c2c-up-weigh_12s_linear_-9s_infinite] motion-reduce:animate-none motion-reduce:opacity-0">
          <use href={ref("tractor-top-empty")} x="54" y="0" width="20" height="51" transform="rotate(180 64 25.5)" />
        </g>
        <g className="[transform-origin:48px_108px] animate-[c2c-boom_6s_ease-in-out_-3s_infinite] motion-reduce:animate-none">
          <path d="M48 108 H74" stroke="#24302a" strokeWidth="7" strokeLinecap="round" />
          <path d="M50 108 H73" stroke="#ffffff" strokeWidth="4" />
          <path d="M54 108 H73" stroke="#c0271c" strokeWidth="4" strokeDasharray="5 4" />
        </g>
        <circle cx="48" cy="108" r="4" fill="#24302a" />

        <rect x="112" y="120" width="36" height="30" rx="3" fill="#fbf4e1" stroke="#8d7a55" strokeWidth="1.5" />
        <rect x="112" y="120" width="36" height="9" rx="3" fill="#2f7d4a" />
        <text x="130" y="164" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#5a3b05">
          Gross Wt
        </text>
        <rect x="75" y="114" width="22" height="60" fill="#6b7a70" stroke="#24302a" strokeWidth="1.5" />
        <rect x="75" y="114" width="22" height="4" fill="#f2b84b" />
        <rect x="75" y="170" width="22" height="4" fill="#f2b84b" />
        <g className="animate-[c2c-down-weigh_12s_linear_infinite] motion-reduce:animate-none motion-reduce:[transform:translateY(118px)]">
          <use href={ref("tractor-top")} x="76" y="0" width="20" height="51" />
        </g>
        <g className="animate-[c2c-down-weigh_12s_linear_-6s_infinite] motion-reduce:animate-none motion-reduce:opacity-0">
          <use href={ref("tractor-top")} x="76" y="0" width="20" height="51" />
        </g>
        <g className="[transform-origin:102px_180px] animate-[c2c-boom-out_6s_ease-in-out_infinite] motion-reduce:animate-none">
          <path d="M102 180 H76" stroke="#24302a" strokeWidth="7" strokeLinecap="round" />
          <path d="M100 180 H77" stroke="#ffffff" strokeWidth="4" />
          <path d="M96 180 H77" stroke="#c0271c" strokeWidth="4" strokeDasharray="5 4" />
        </g>
        <circle cx="102" cy="180" r="4" fill="#24302a" />
      </svg>

      {/* Center to yard: trucks leave the center, stop at the gate, then drive on to the yard */}
      <svg
        aria-hidden="true"
        width="88"
        height="38"
        viewBox="0 0 150 64"
        style={CENTER_EXIT_PATH}
        className="absolute left-0 top-0 animate-[c2c-center-exit_12s_linear_infinite] motion-reduce:animate-none motion-reduce:[offset-distance:800px]"
      >
        <use href={ref("lorry")} width="150" height="64" />
      </svg>
      <svg
        aria-hidden="true"
        width="88"
        height="38"
        viewBox="0 0 150 64"
        style={CENTER_EXIT_PATH}
        className="absolute left-0 top-0 animate-[c2c-center-exit_12s_linear_-6s_infinite] motion-reduce:animate-none motion-reduce:opacity-0"
      >
        <use href={ref("lorry")} width="150" height="64" />
      </svg>
      {/* Gate 2 on Collection Center right boundary (center ends x=724; boom pivot at local x=48) */}
      <svg
        role="img"
        aria-label="Gate 2: loaded trucks leave the center for the yard"
        width="100"
        height="100"
        viewBox="0 0 100 100"
        className="absolute left-[676px] top-[800px]"
      >
        <rect x="44" y="50" width="8" height="8" rx="1.5" fill="#f2b84b" stroke="#24302a" strokeWidth="1.5" />
        <rect x="44" y="86" width="8" height="8" rx="1.5" fill="#f2b84b" stroke="#24302a" strokeWidth="1.5" />
        <g className="[transform-origin:48px_56px] animate-[c2c-boom_6s_ease-in-out_infinite] motion-reduce:animate-none">
          <path d="M48 56 V88" stroke="#24302a" strokeWidth="6" strokeLinecap="round" />
          <path d="M48 58 V87" stroke="#ffffff" strokeWidth="3.5" />
          <path d="M48 62 V87" stroke="#c0271c" strokeWidth="3.5" strokeDasharray="5 4" />
        </g>
        <circle cx="48" cy="56" r="3.5" fill="#24302a" />
      </svg>

      {/* Farm */}
      <svg
        role="img"
        aria-label="Sugarcane farm"
        width="150"
        height="157"
        viewBox="0 0 182 190"
        className="absolute left-[24px] top-[100px]"
      >
        <path d="M12 138 L91 108 L170 138 L91 172 Z" fill="#9b6a3c" />
        <path d="M12 138 L91 172 V184 L12 150 Z" fill="#75492a" />
        <path d="M170 138 L91 172 V184 L170 150 Z" fill="#5f3a20" />
        <use href={ref("cane")} x="52" y="40" width="36" height="86" />
        <use href={ref("cane")} x="80" y="34" width="40" height="92" />
        <use href={ref("cane")} x="30" y="56" width="36" height="82" />
        <use href={ref("cane")} x="108" y="52" width="36" height="86" />
        <use href={ref("cane")} x="64" y="52" width="40" height="94" />
        <use href={ref("cane")} x="14" y="70" width="32" height="72" />
        <use href={ref("cane")} x="128" y="68" width="32" height="74" />
        <use href={ref("cane")} x="44" y="68" width="38" height="88" />
        <use href={ref("cane")} x="92" y="66" width="38" height="90" />
        <use href={ref("cane")} x="70" y="76" width="36" height="86" />
      </svg>
      <div className="absolute left-[49px] top-[256px] flex h-[30px] w-[100px] items-center justify-center rounded-[15px] bg-[#12372a] text-[14px] font-extrabold text-[#ffffff]">
        Farm
          </div>

      <div className="absolute left-[808px] top-[148px] box-border flex h-[22px] w-[100px] items-center justify-center rounded-[11px] border border-[#d9a437] bg-[#fbe3a6] text-[12px] font-extrabold text-[#5a3b05]">
        Gate Vehicles
      </div>

      {/* Inside the center: farmer vehicle holding time, pointing at the farm road between Gate 1 and the center */}
      <svg aria-hidden="true" width="72" height="16" viewBox="0 0 72 16" className="absolute left-[122px] top-[582px]">
        <path d="M2 8 L11 3 V13 Z" fill="#12372a" />
        <path d="M11 8 H66" stroke="#12372a" strokeWidth="2" strokeDasharray="4 3" />
        <circle cx="66" cy="8" r="4" fill="#12372a" stroke="#ffffff" strokeWidth="1.5" />
      </svg>
      <section
        aria-label="Center farmer vehicles"
        className={`absolute left-[160px] top-[462px] z-[1] hover:z-[20] box-border w-[540px] px-[12px] pb-[10px] pt-[6px] ${CARD}`}
      >
        <DataTable
          data={farmTable}
          colTooltips={{ 3: "Katchha Token at Center to Gross Weighment at Center\n(Center farmer vehicles only)" }}
        />
      </section>

      {/* Truck holding, above the road from the center to the yard */}
      <section className="absolute left-[160px] top-[736px] z-[1] hover:z-[20] box-border flex h-[106px] w-[540px] flex-col items-center justify-center gap-[2px] rounded-[16px] border border-t-4 border-[#e6dcc0] border-t-[#c0271c] bg-[#ffffff] px-[18px] py-[8px] shadow-[0_10px_26px_rgba(18,55,42,0.12)]">
        <h2 className="m-0 flex items-center gap-[7px] text-[14px] font-bold text-[#55675c]">
          <Clock size={16} color="#c0271c" />
          Avg. Truck Holding Time at Center
          <InfoTip text={"Gross Weighment at Center to Challan Issue at Center\n(Center trucks only)"} align="center" />
        </h2>
        <div className="flex items-baseline gap-[6px]">
          <span className="text-[40px] font-extrabold leading-[46px] text-[#12372a] tabular-nums">{truckHolding}</span>
        </div>
        <Change
          delta={truckHoldDelta}
          compareLabel={compareLabel}
          priorValue={truckHoldPrior}
          suffix=" vs PY"
          className="rounded-[11px] px-[11px] py-[4px] text-[12px] font-extrabold"
        />
      </section>

      {/* Total trips + transit: above the center→yard road, between center boundary and Yard */}
      <section
        className={`absolute left-[738px] top-[688px] z-[2] hover:z-[20] box-border h-[152px] w-[176px] border-t-4 border-t-[#2f7d4a] px-[10px] py-[8px] ${CARD}`}
      >
        <div className="flex items-center justify-between gap-[4px]">
          <h2 className="m-0 flex min-w-0 items-center gap-[5px] text-[11px] font-bold text-[#55675c]">
            <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#2f7d4a" strokeWidth="2" className="shrink-0">
              <path d="M3 6h11v10H3zM14 10h4l3 3v3h-7" />
              <circle cx="7" cy="17.5" r="1.8" />
              <circle cx="17" cy="17.5" r="1.8" />
            </svg>
            <span>Total Trips</span>
          </h2>
          <Change
            delta={tripsDelta}
            compareLabel={compareLabel}
            priorValue={tripsPrior}
            upIsGood
            className="shrink-0 rounded-[10px] px-[7px] py-[2px] text-[10px] font-extrabold"
          />
        </div>
        <div className="mt-[2px] flex items-baseline gap-[4px]">
          <span className="text-[28px] font-extrabold leading-[32px] text-[#12372a] tabular-nums">
            {totalTrips != null ? intFmt(totalTrips) : intFmt(centerTrips)}
          </span>
          <span className="text-[11px] font-bold text-[#55675c]">trips</span>
        </div>
        <div className="mt-[5px] flex items-start justify-between gap-[4px] border-t border-t-[#dde5cf] pt-[6px]">
          <div className="min-w-0">
            <div className="flex items-start gap-[3px] text-[10px] font-bold leading-[13px] text-[#55675c]">
              <span>Average Transit Time</span>
              <InfoTip text={"Challan Issue at Center to Katchha Token at Yard\n(Center trucks only)"} align="center" />
            </div>
            <div className="mt-[2px] flex items-baseline gap-[4px]">
              <span className="text-[18px] font-extrabold leading-[22px] text-[#12372a] tabular-nums">{avgCenterWait}</span>
            </div>
          </div>
          <Change
            delta={transitDelta}
            compareLabel={compareLabel}
            priorValue={transitPrior}
            className="mt-[1px] shrink-0 rounded-[10px] px-[7px] py-[2px] text-[10px] font-extrabold"
          />
        </div>
      </section>

      {/* Collection center */}
      <svg
        role="img"
        aria-label="Cane collection center"
        width="130"
        height="107"
        viewBox="0 0 200 164"
        className="absolute left-[34px] top-[626px]"
      >
        <ellipse cx="100" cy="144" rx="96" ry="16" fill="#cdbb8e" />
        <path d="M34 66 H150 V140 H34 Z" fill="#f4ead2" />
        <path d="M22 68 L92 24 L162 68 Z" fill="#2f7d4a" />
        <path d="M22 68 H162" stroke="#1d5532" strokeWidth="5" />
        <path d="M74 94 H112 V140 H74 Z" fill="#6b4424" />
        <path d="M44 86 H64 V104 H44 Z M122 86 H140 V104 H122 Z" fill="#8fc3d6" />
        <path d="M164 90 V142" stroke="#4a2f19" strokeWidth="4" />
        <path d="M164 92 H192 L184 101 L192 110 H164 Z" fill="#f2b84b" />
      </svg>
      <h2 className="absolute left-[237px] top-[414px] m-0 flex h-[34px] w-[190px] items-center justify-center rounded-[17px] bg-[#12372a] text-[15px] font-extrabold text-[#ffffff]">
        Collection Center
      </h2>
      <div className="absolute left-[771px] top-[900px] box-border flex h-[22px] w-[118px] items-center justify-center rounded-[11px] border border-[#d9a437] bg-[#fbe3a6] text-[12px] font-extrabold text-[#5a3b05]">
        Center Vehicles
      </div>

      {/* Yard */}
      <div className="absolute left-[926px] top-[118px] box-border h-[832px] w-[460px] rounded-[22px] border border-[#e6d6ac] bg-[#fbf4e1]" />
      <h2 className="absolute left-[1098px] top-[102px] m-0 flex h-[34px] w-[116px] items-center justify-center rounded-[17px] bg-[#12372a] text-[15px] font-extrabold text-[#ffffff]">
        Yard
      </h2>
      <section
        aria-label="Farmers vehicles waiting at yard"
        className="absolute left-[938px] top-[148px] z-[1] hover:z-[20] box-border w-[436px] rounded-[14px] border border-[#e6dcc0] bg-[#ffffff] px-[10px] pb-[10px] pt-[8px] shadow-[0_8px_22px_rgba(18,55,42,0.09)]"
      >
        <h2 className="m-0 mb-[6px] px-[2px] text-[13px] font-extrabold leading-[16px] text-[#12372a]">
          Farmers vehicles waiting at yard
        </h2>
        <DataTable
          data={yardTable}
          colTooltips={{ 3: "Katchha Token at Yard to Gross Weighment at Mill Gate\n(Gate vehicles only)" }}
        />
      </section>

      {/* Center trucks waiting at yard — no mode split */}
      <section className="absolute left-[938px] top-[408px] z-[1] hover:z-[20] box-border flex h-[84px] w-[436px] items-center justify-between gap-[12px] rounded-[14px] border border-l-4 border-[#e6dcc0] border-l-[#2f7d4a] bg-[#ffffff] py-0 pl-[14px] pr-[12px] shadow-[0_8px_22px_rgba(18,55,42,0.09)]">
          <div>
          <h2 className="m-0 flex items-center gap-[6px] text-[12px] font-bold leading-[15px] text-[#55675c]">
            <Clock size={13} color="#2f7d4a" />
            Avg. Yard Holding Time – Center Trucks
            <InfoTip text={"Katchha Token at Yard to Gross weighment at mill gate\n(Center trucks only)\nTrucks = unique CHALLAN with KTOKENDATETIME filled"} align="left" />
          </h2>
          <div className="flex items-baseline gap-[4px]">
            <span className="text-[28px] font-extrabold leading-[32px] text-[#12372a] tabular-nums">{avgCenterYardWait}</span>
            </div>
          <div className="mt-[2px] text-[12px] font-bold tabular-nums text-[#55675c]">
            {centerYardVehicles} trucks
          </div>
        </div>
        <Change
          delta={centerYardWaitDelta}
          compareLabel={compareLabel}
          priorValue={centerYardWaitPrior}
          suffix=" vs PY"
          className="whitespace-nowrap rounded-[10px] px-[10px] py-[3px] text-[12px] font-extrabold"
        />
      </section>

      {/* Tractors and trucks parked in the yard */}
      <svg
        role="img"
        aria-label="Tractors and trucks parked in the yard"
        width="436"
        height="210"
        viewBox="0 0 436 232"
        className="absolute left-[938px] top-[504px]"
        preserveAspectRatio="xMidYMid meet"
      >
        <rect x="0" y="0" width="436" height="232" rx="14" fill="#d9cba6" />
        <g stroke="#fffaf0" strokeWidth="2.5" fill="none">
          <path d="M8 8 V100 M78 8 V100 M148 8 V100 M218 8 V100 M288 8 V100 M358 8 V100 M428 8 V100" />
          <path d="M8 132 V224 M78 132 V224 M148 132 V224 M218 132 V224 M288 132 V224 M358 132 V224 M428 132 V224" />
          <path d="M14 116 H422" strokeDasharray="12 10" />
        </g>
        <use href={ref("tractor-top")} x="17" y="4" width="44" height="96" />
        <use href={ref("lorry-top")} x="86" y="4" width="44" height="96" />
        <use href={ref("tractor-top")} x="227" y="4" width="44" height="96" />
        <use href={ref("lorry-top")} x="367" y="4" width="44" height="96" />
        <use href={ref("lorry-top")} x="17" y="132" width="44" height="96" />
        <use href={ref("tractor-top")} x="157" y="132" width="44" height="96" />
        <use href={ref("lorry-top")} x="297" y="132" width="44" height="96" />
        <use href={ref("tractor-top")} x="367" y="132" width="44" height="96" />
      </svg>
      <section className="absolute left-[996px] top-[726px] z-[1] hover:z-[20] box-border flex h-[196px] w-[320px] flex-col items-center justify-center gap-[6px] overflow-hidden rounded-[16px] border border-t-4 border-[#e6dcc0] border-t-[#c0271c] bg-[#ffffff] px-[14px] py-[12px] shadow-[0_10px_26px_rgba(18,55,42,0.12)]">
        <h2 className="m-0 flex w-full items-start justify-center gap-[6px] text-center text-[12px] font-bold leading-[15px] text-[#55675c]">
          <Clock size={14} color="#c0271c" className="mt-[1px] shrink-0" />
          <span className="min-w-0">
            Avg. Yard Holding Time
            <br />
            (Centre Trucks + Gate Vehicles)
          </span>
          <InfoTip
            title="Weighted average"
            lines={[
              "(Farmer vehicles at the gate × their average wait) + (unique challans with a Kachha Token at the yard × their average wait), divided by farmer vehicles + those challans.",
              "Farmer wait: Katchha Token at Yard to Gross weighment at the mill gate.",
              "Truck count: each CHALLAN once, only when KTOKENDATETIME is filled. That challan's wait is the average of its Yard Waiting (Hrs) values that are not negative.",
            ]}
            align="center"
          />
        </h2>
        <div className="flex items-baseline gap-[6px]">
          <span className="text-[48px] font-extrabold leading-[54px] text-[#12372a] tabular-nums">{avgYardWait}</span>
        </div>
        <Change
          delta={yardWaitDelta}
          compareLabel={compareLabel}
          priorValue={yardWaitPrior}
          suffix=" vs PY"
          className="rounded-[11px] px-[11px] py-[4px] text-[12px] font-extrabold"
        />
      </section>

      {/* Mill premise */}
      <div className="absolute left-[1516px] top-[118px] box-border h-[832px] w-[420px] rounded-[22px] border border-[#bfd6c4] bg-[#e6f0e6]" />
      <h2 className="absolute left-[1646px] top-[102px] m-0 flex h-[34px] w-[160px] items-center justify-center rounded-[17px] bg-[#12372a] text-[15px] font-extrabold text-[#ffffff]">
        Mill Premise
      </h2>

      {/* Time at Donga */}
      <section className="absolute left-[1534px] top-[150px] z-[1] hover:z-[20] box-border flex h-[250px] w-[306px] flex-col rounded-[18px] border border-t-[5px] border-[#cfe0d2] border-t-[#2f7d4a] bg-[#ffffff] px-[20px] pb-[8px] pt-[18px] shadow-[0_10px_26px_rgba(18,55,42,0.1)]">
        <h3 className="[margin:0_0_8px] flex items-center gap-[9px] text-[19px] font-extrabold text-[#12372a]">
          <Clock size={21} color="#2f7d4a" />
          Avg. Time at Donga
        </h3>
        <div className="flex flex-1 items-center justify-between gap-[8px]">
          <div className="flex items-center gap-[6px] text-[14px] font-bold text-[#55675c]">
            <span>Farmers vehicles</span>
            <InfoTip text={"Gross weighment to tare weighment"} align="left" />
          </div>
          <div className="flex flex-col items-end gap-[2px]">
            <div className="flex items-baseline gap-[6px]">
              <span className="text-[52px] font-extrabold leading-[62px] text-[#12372a] tabular-nums">{gateDonga}</span>
            </div>
            <Change
              delta={gateDongaDelta}
              compareLabel={compareLabel}
              priorValue={gateDongaPrior}
              suffix=" vs PY"
              className="rounded-[10px] px-[9px] py-[3px] text-[12px] font-extrabold"
            />
          </div>
        </div>
        <div className="flex flex-1 items-center justify-between gap-[8px] border-t border-t-[#cfe0d2]">
          <div className="flex items-center gap-[6px] text-[14px] font-bold text-[#55675c]">
            <span>Center trucks</span>
            <InfoTip text={"Gross weighment to tare weighment"} align="left" />
          </div>
          <div className="flex flex-col items-end gap-[2px]">
            <div className="flex items-baseline gap-[6px]">
              <span className="text-[52px] font-extrabold leading-[62px] text-[#12372a] tabular-nums">{centerDonga}</span>
            </div>
            <Change
              delta={centerDongaDelta}
              compareLabel={compareLabel}
              priorValue={centerDongaPrior}
              suffix=" vs PY"
              className="rounded-[10px] px-[9px] py-[3px] text-[12px] font-extrabold"
            />
          </div>
        </div>
      </section>

      {/* Weighment gate and weighbridge */}
      <svg
        role="img"
        aria-label="Weighment gate: loaded trucks and tractors coming in stop on the gross weighbridge; empty vehicles coming out of the mill stop on the tare weighbridge; the barrier lifts after each weighment"
        width="458"
        height="252"
        viewBox="-78 0 458 252"
        className="absolute left-[1386px] top-[412px]"
      >
        {/* Two-lane road from the yard edge: far lane goes out of the mill, near lane comes in */}
        <rect x="-78" y="176" width="458" height="76" fill="#d3bd92" />
        <path d="M-78 214 H380" stroke="#fffaf0" strokeWidth="2" strokeDasharray="8 7" />

        <rect x="62" y="34" width="14" height="142" fill="#f4ead2" stroke="#8d7a55" strokeWidth="2" />
        <rect x="350" y="34" width="14" height="142" fill="#f4ead2" stroke="#8d7a55" strokeWidth="2" />
        <rect x="58" y="166" width="22" height="12" fill="#6b4424" />
        <rect x="346" y="166" width="22" height="12" fill="#6b4424" />
        <rect x="50" y="8" width="326" height="38" rx="8" fill="#12372a" />
        <path d="M58 46 H368" stroke="#f2b84b" strokeWidth="4" />

        {/* Signal for incoming (left) and outgoing (right) vehicles */}
        <rect x="96" y="46" width="4" height="10" fill="#34443b" />
        <rect x="87" y="54" width="22" height="42" rx="6" fill="#24302a" />
        <circle
          cx="98"
          cy="65"
          r="7"
          fill="#e03a2c"
          className="animate-[c2c-stop-light_6s_linear_infinite] motion-reduce:animate-none"
        />
        <circle
          cx="98"
          cy="84"
          r="7"
          fill="#3a4a41"
          className="animate-[c2c-go-light_6s_linear_infinite] motion-reduce:animate-none"
        />
        <rect x="324" y="46" width="4" height="10" fill="#34443b" />
        <rect x="315" y="54" width="22" height="42" rx="6" fill="#24302a" />
        <circle
          cx="326"
          cy="65"
          r="7"
          fill="#e03a2c"
          className="animate-[c2c-stop-light_6s_linear_-3s_infinite] motion-reduce:animate-none"
        />
        <circle
          cx="326"
          cy="84"
          r="7"
          fill="#3a4a41"
          className="animate-[c2c-go-light_6s_linear_-3s_infinite] motion-reduce:animate-none"
        />

        <rect x="140" y="82" width="124" height="94" fill="#fbf4e1" stroke="#8d7a55" strokeWidth="2" />
        <path d="M130 84 L146 62 H258 L274 84 Z" fill="#2f7d4a" />
        <rect x="154" y="96" width="62" height="44" rx="3" fill="#bfe0ea" stroke="#34443b" strokeWidth="3" />
        <circle cx="174" cy="115" r="8" fill="#8a5a32" />
        <path d="M160 138 C160 120 188 120 188 138 Z" fill="#2f6f9f" />
        <rect x="192" y="112" width="18" height="14" rx="2" fill="#24302a" />
        <path d="M201 126 V132 M194 133 H208" stroke="#24302a" strokeWidth="2" />
        <rect x="226" y="96" width="28" height="80" fill="#8a5a32" />
        <circle cx="231" cy="138" r="2.5" fill="#f2b84b" />

        {/* Far lane: tare weighbridge for empty vehicles leaving the mill */}
        <rect x="120" y="196" width="156" height="10" rx="2" fill="#6b7a70" stroke="#24302a" strokeWidth="2" />
        <path d="M126 201 H270" stroke="#cfd8d2" strokeWidth="3" strokeDasharray="3 6" />
        <path d="M110 206 L120 196 V206 Z M286 206 L276 196 V206 Z" fill="#34443b" />
        <rect x="120" y="207" width="156" height="5" fill="#f2b84b" />
        <path d="M120 209.5 H276" stroke="#24302a" strokeWidth="5" strokeDasharray="8 10" />
        <text x="298" y="211" fontSize="10" fontWeight="800" letterSpacing="0.6" fill="#5a3b05">
          ← TARE WT
        </text>
        <g className="animate-[c2c-weigh-out_12s_linear_-3s_infinite] motion-reduce:animate-none motion-reduce:[transform:translateX(133px)]">
          <use href={ref("lorry-empty")} x="0" y="141" width="130" height="56" transform="matrix(-1 0 0 1 130 0)" />
        </g>
        <g className="animate-[c2c-weigh-out_12s_linear_-9s_infinite] motion-reduce:animate-none motion-reduce:opacity-0">
          <use href={ref("farm-tractor-empty")} x="0" y="141" width="130" height="56" transform="matrix(-1 0 0 1 130 0)" />
        </g>
        <rect x="96" y="146" width="16" height="52" rx="3" fill="#f2b84b" stroke="#24302a" strokeWidth="2" />
        <g className="[transform-origin:104px_156px] animate-[c2c-boom-out_6s_ease-in-out_-3s_infinite] motion-reduce:animate-none">
          <path d="M104 156 H44" stroke="#24302a" strokeWidth="12" strokeLinecap="round" />
          <path d="M102 156 H45" stroke="#ffffff" strokeWidth="8" />
          <path d="M94 156 H45" stroke="#c0271c" strokeWidth="8" strokeDasharray="9 8" />
        </g>
        <circle cx="104" cy="156" r="6" fill="#24302a" />

        {/* Near lane: gross weighbridge for loaded vehicles coming in */}
        <rect x="104" y="234" width="156" height="10" rx="2" fill="#6b7a70" stroke="#24302a" strokeWidth="2" />
        <path d="M110 239 H254" stroke="#cfd8d2" strokeWidth="3" strokeDasharray="3 6" />
        <path d="M94 244 L104 234 V244 Z M270 244 L260 234 V244 Z" fill="#34443b" />
        <rect x="104" y="245" width="156" height="5" fill="#f2b84b" />
        <path d="M104 247.5 H260" stroke="#24302a" strokeWidth="5" strokeDasharray="8 10" />
        <text x="6" y="231" fontSize="10" fontWeight="800" letterSpacing="0.6" fill="#5a3b05">
          GROSS WT →
        </text>
        <g className="animate-[c2c-weigh_12s_linear_infinite] motion-reduce:animate-none motion-reduce:[transform:translateX(112px)]">
          <use href={ref("lorry")} x="0" y="179" width="130" height="56" />
        </g>
        <g className="animate-[c2c-weigh_12s_linear_-6s_infinite] motion-reduce:animate-none motion-reduce:opacity-0">
          <use href={ref("farm-tractor")} x="0" y="179" width="130" height="56" />
        </g>
        <rect x="272" y="184" width="16" height="52" rx="3" fill="#f2b84b" stroke="#24302a" strokeWidth="2" />
        <g className="[transform-origin:280px_194px] animate-[c2c-boom_6s_ease-in-out_infinite] motion-reduce:animate-none">
          <path d="M280 194 H346" stroke="#24302a" strokeWidth="12" strokeLinecap="round" />
          <path d="M282 194 H345" stroke="#ffffff" strokeWidth="8" />
          <path d="M290 194 H345" stroke="#c0271c" strokeWidth="8" strokeDasharray="9 8" />
        </g>
        <circle cx="280" cy="194" r="6" fill="#24302a" />
      </svg>
      <div className="absolute left-[1514px] top-[420px] flex h-[34px] w-[326px] items-center justify-center text-[15px] font-extrabold text-[#ffffff]">
        Weighment Gate
      </div>

      {/* Cane holding time — overall + center + gate */}
      <section className="absolute left-[1534px] top-[678px] z-[1] hover:z-[20] box-border flex h-[248px] w-[306px] flex-col rounded-[18px] border border-t-[5px] border-[#cfe0d2] border-t-[#c7851b] bg-[#ffffff] px-[16px] pb-[8px] pt-[12px] shadow-[0_10px_26px_rgba(18,55,42,0.1)]">
        <h2 className="m-0 mb-[4px] flex items-center gap-[7px] text-[15px] font-extrabold text-[#12372a]">
          <Clock size={17} color="#a96c0c" />
          Cane-weighted Holding Time
          <InfoTip
            title="Cane-qty weighted holding time"
            lines={[
              "Gate: Katchha Token at Yard → Gross at mill gate",
              "Center: Katchha Token at Center → Gross at mill gate",
              "Overall: center trucks + farmer vehicles",
            ]}
            align="right"
          />
        </h2>
        <div className="flex flex-1 items-center justify-between gap-[8px]">
          <div className="flex items-center gap-[6px] text-[13px] font-bold text-[#55675c]">
            <span>Gate vehicles</span>
            <InfoTip text={"Katchha Token at Yard → Gross at mill gate"} align="left" />
          </div>
          <div className="flex flex-col items-end gap-[1px]">
            <span className="text-[34px] font-extrabold leading-[38px] text-[#12372a] tabular-nums">{caneHoldingGate}</span>
            <Change
              delta={caneHoldGateDelta}
              compareLabel={compareLabel}
              priorValue={caneHoldGatePrior}
              suffix=" vs PY"
              className="rounded-[10px] px-[8px] py-[2px] text-[11px] font-extrabold"
            />
          </div>
        </div>
        <div className="flex flex-1 items-center justify-between gap-[8px] border-t border-t-[#e8dcc0]">
          <div className="flex items-center gap-[6px] text-[13px] font-bold text-[#55675c]">
            <span>Center vehicles</span>
            <InfoTip text={"Katchha Token at Center → Gross at mill gate"} align="left" />
          </div>
          <div className="flex flex-col items-end gap-[1px]">
            <span className="text-[34px] font-extrabold leading-[38px] text-[#12372a] tabular-nums">{caneHoldingCenter}</span>
            <Change
              delta={caneHoldCenterDelta}
              compareLabel={compareLabel}
              priorValue={caneHoldCenterPrior}
              suffix=" vs PY"
              className="rounded-[10px] px-[8px] py-[2px] text-[11px] font-extrabold"
            />
          </div>
        </div>
        <div className="flex flex-1 items-center justify-between gap-[8px] border-t border-t-[#e8dcc0]">
          <div className="flex items-center gap-[6px] text-[13px] font-bold text-[#55675c]">
            <span>Overall</span>
          </div>
          <div className="flex flex-col items-end gap-[1px]">
            <span className="text-[34px] font-extrabold leading-[38px] text-[#12372a] tabular-nums">{caneHolding}</span>
            <Change
              delta={caneHoldDelta}
              compareLabel={compareLabel}
              priorValue={caneHoldPrior}
              suffix=" vs PY"
              className="rounded-[10px] px-[8px] py-[2px] text-[11px] font-extrabold"
            />
          </div>
        </div>
      </section>

      {/* Moving cane carrier and rotating mill rollers */}
      <svg
        role="img"
        aria-label="Moving cane carrier feeding the mill rollers"
        width="80"
        height="782"
        viewBox="0 0 80 782"
        className="absolute left-[1848px] top-[148px]"
      >
        <rect x="6" y="14" width="68" height="672" rx="6" fill="#8d9b92" stroke="#34443b" strokeWidth="2" />
        <svg x="14" y="22" width="52" height="656" viewBox="0 0 52 656">
          <rect x="0" y="0" width="52" height="656" fill="#24302a" />
          <g className="animate-[c2c-belt_2s_linear_infinite] motion-reduce:animate-none">
            <path d="M26 -112 V660" stroke="#52665b" strokeWidth="52" strokeDasharray="5 23" />
            <use href={ref("bundle")} y="-104" width="52" height="70" />
            <use href={ref("bundle")} y="8" width="52" height="70" />
            <use href={ref("bundle")} y="120" width="52" height="70" />
            <use href={ref("bundle")} y="232" width="52" height="70" />
            <use href={ref("bundle")} y="344" width="52" height="70" />
            <use href={ref("bundle")} y="456" width="52" height="70" />
            <use href={ref("bundle")} y="568" width="52" height="70" />
          </g>
        </svg>
        <path d="M10 40 V660 M70 40 V660" stroke="#f4ead2" strokeWidth="3" strokeDasharray="2 54" strokeLinecap="round" />
        <rect x="4" y="8" width="72" height="18" rx="9" fill="#34443b" />
        <circle cx="14" cy="17" r="4" fill="#f2b84b" />
        <circle cx="66" cy="17" r="4" fill="#f2b84b" />
        <path d="M12 686 H68 L60 698 H20 Z" fill="#6b7a70" />
        <g className="[transform-origin:40px_714px] animate-[c2c-spin_3s_linear_infinite] motion-reduce:animate-none">
          <circle cx="40" cy="714" r="19" fill="#dfe6e2" stroke="#34443b" strokeWidth="5" strokeDasharray="6 3.95" />
          <path d="M40 699 V729 M25 714 H55" stroke="#6b7a70" strokeWidth="3" />
          <circle cx="40" cy="714" r="6" fill="#c7851b" />
        </g>
        <g className="[transform-origin:20px_748px] animate-[c2c-spin-back_3s_linear_infinite] motion-reduce:animate-none">
          <circle cx="20" cy="748" r="16" fill="#dfe6e2" stroke="#34443b" strokeWidth="5" strokeDasharray="6 4.05" />
          <path d="M20 736 V760 M8 748 H32" stroke="#6b7a70" strokeWidth="3" />
          <circle cx="20" cy="748" r="5" fill="#c7851b" />
        </g>
        <g className="[transform-origin:60px_748px] animate-[c2c-spin-back_3s_linear_infinite] motion-reduce:animate-none">
          <circle cx="60" cy="748" r="16" fill="#dfe6e2" stroke="#34443b" strokeWidth="5" strokeDasharray="6 4.05" />
          <path d="M60 736 V760 M48 748 H72" stroke="#6b7a70" strokeWidth="3" />
          <circle cx="60" cy="748" r="5" fill="#c7851b" />
        </g>
        <rect x="2" y="768" width="76" height="12" rx="3" fill="#12372a" />
      </svg>
      </div>
    </div>
  );
}

function priorHrsLabel(value) {
  const formatted = hrs(value);
  return formatted === "—" ? null : formatted;
}

function priorTripsLabel(value) {
  const formatted = intFmt(value);
  return formatted === "—" ? null : `${formatted} trips`;
}

function ProcurementCutToCrushScene({
  centerVehRows = [],
  totalTrips,
  tripsDelta,
  priorTrips,
  transitDelta,
  priorTransit,
  centerTrips,
  avgCenterWait,
  truckHolding,
  truckHoldDelta,
  priorTruckHolding,
  yardRows = [],
  avgYardWait,
  yardWaitDelta,
  priorYardWait,
  avgCenterYardWait,
  centerYardWaitDelta,
  priorCenterYardWait,
  centerYardVehicles,
  caneHolding,
  caneHoldDelta,
  priorCaneHolding,
  caneHoldingCenter,
  caneHoldCenterDelta,
  priorCaneHoldingCenter,
  caneHoldingGate,
  caneHoldGateDelta,
  priorCaneHoldingGate,
  avgDongaWait,
  gateDonga,
  gateDongaDelta,
  priorGateDonga,
  centerDongaDelta,
  priorCenterDonga,
  compareLabel,
  className = "",
}) {
  const hostRef = useRef(null);
  const rawId = useId();
  const uid = `ctc${String(rawId).replace(/[^a-zA-Z0-9]/g, "")}`;
  const [scale, setScale] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const farmTable = useMemo(
    () => splitTable(centerVehRows, ["Mode", "Vehicles", "Cane (Q)", "Avg. Farmer Vehicle\nHolding Time"], ["mode", "veh", "cane", "time"]),
    [centerVehRows],
  );
  const yardTable = useMemo(
    () => splitTable(yardRows, ["Mode", "Vehicles", "Cane (Q)", "Avg Time", "Dev. (>8H)"], ["mode", "veh", "cane", "avg", "dev"]),
    [yardRows],
  );

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    const fit = () => {
      const w = el.clientWidth || CANVAS_W;
      const h = el.clientHeight || CANVAS_H;
      setScale(Math.max(0.35, Math.min(w / CANVAS_W, h / CANVAS_H, 2)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement === hostRef.current));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = async () => {
    const el = hostRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) await document.exitFullscreen?.();
      else await el.requestFullscreen?.();
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      ref={hostRef}
      className={`relative flex h-full min-h-[420px] w-full justify-center overflow-hidden rounded-2xl border border-[#dde5cf] bg-[#f7f5ef]/45 pt-1 ${isFullscreen ? "items-center" : "items-start"} ${className}`}
    >
      <button
        type="button"
        onClick={toggleFullscreen}
        className="absolute right-3 top-3 z-20 rounded-xl border border-[#dde5cf] bg-white/90 p-2 text-[#12372a] shadow-sm backdrop-blur-md transition-colors hover:border-[#2f7d4a] hover:text-[#2f7d4a]"
        title={isFullscreen ? "Exit fullscreen" : "Expand fullscreen"}
        aria-label={isFullscreen ? "Exit fullscreen" : "Expand fullscreen"}
      >
        {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
      </button>
      <div style={{ width: CANVAS_W * scale, height: CANVAS_H * scale, overflow: "hidden" }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: "0 0" }}>
          <Canvas
            uid={uid}
            farmTable={farmTable}
            yardTable={yardTable}
            totalTrips={totalTrips}
            tripsDelta={tripsDelta}
            tripsPrior={priorTripsLabel(priorTrips)}
            transitDelta={transitDelta}
            transitPrior={priorHrsLabel(priorTransit)}
            centerTrips={intFmt(centerTrips)}
            avgCenterWait={hrs(avgCenterWait)}
            truckHolding={hrs(truckHolding)}
            truckHoldDelta={truckHoldDelta}
            truckHoldPrior={priorHrsLabel(priorTruckHolding)}
            avgYardWait={hrs(avgYardWait)}
            yardWaitDelta={yardWaitDelta}
            yardWaitPrior={priorHrsLabel(priorYardWait)}
            avgCenterYardWait={hrs(avgCenterYardWait)}
            centerYardWaitDelta={centerYardWaitDelta}
            centerYardWaitPrior={priorHrsLabel(priorCenterYardWait)}
            centerYardVehicles={intFmt(centerYardVehicles)}
            caneHolding={hrs(caneHolding)}
            caneHoldDelta={caneHoldDelta}
            caneHoldPrior={priorHrsLabel(priorCaneHolding)}
            caneHoldingCenter={hrs(caneHoldingCenter)}
            caneHoldCenterDelta={caneHoldCenterDelta}
            caneHoldCenterPrior={priorHrsLabel(priorCaneHoldingCenter)}
            caneHoldingGate={hrs(caneHoldingGate)}
            caneHoldGateDelta={caneHoldGateDelta}
            caneHoldGatePrior={priorHrsLabel(priorCaneHoldingGate)}
            gateDonga={hrs(gateDonga)}
            gateDongaDelta={gateDongaDelta}
            gateDongaPrior={priorHrsLabel(priorGateDonga)}
            centerDonga={hrs(avgDongaWait)}
            centerDongaDelta={centerDongaDelta}
            centerDongaPrior={priorHrsLabel(priorCenterDonga)}
            compareLabel={compareLabel}
          />
        </div>
      </div>
    </div>
  );
}

export default React.memo(ProcurementCutToCrushScene);
