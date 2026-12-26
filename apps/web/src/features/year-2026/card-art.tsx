import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import { formatCount, type ItemId } from "./year";

// Hình trên mỗi thẻ: một mẩu giao diện hay cảnh quen thuộc của dân backend, chỉ xám và mực (màu xanh để dành cho nút). Trang trí, nội
// dung đã nằm trong câu hỏi nên trình đọc màn hình bỏ qua.
const INK = "var(--foreground)";
const SOFT = "var(--border-strong)";
const FAINT = "var(--secondary)";
const PAPER = "var(--card)";
const GREY = "var(--muted-foreground)";

function Art({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 320 180" aria-hidden className="block w-full" fontFamily="inherit" fontSize="12" fill={GREY}>
      {children}
    </svg>
  );
}

function Bar({ x, y, width, height = 8, fill = SOFT, opacity }: { x: number; y: number; width: number; height?: number; fill?: string; opacity?: number }) {
  return <rect x={x} y={y} width={width} height={height} rx={Math.min(height / 2, 4)} fill={fill} opacity={opacity} />;
}

function Tick({ x, y, color = INK }: { x: number; y: number; color?: string }) {
  return <path d={`M${x} ${y}l3.5 3.5 7-7.5`} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />;
}

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

function Friday({ locale }: { locale: Locale }) {
  const days = locale === "vi" ? ["T2", "T3", "T4", "T5", "T6"] : ["Mon", "Tue", "Wed", "Thu", "Fri"];
  const blocks = [[[34, 22], [70, 40]], [[42, 46]], [[34, 16], [62, 30], [112, 20]], [[50, 34], [96, 22]], [[34, 26]]];
  return (
    <Art>
      {days.map((day, column) => {
        const x = 12 + column * 60;
        const isFriday = column === 4;
        return (
          <g key={day}>
            <text x={x + 28} y="18" textAnchor="middle" fill={isFriday ? INK : GREY} fontWeight={isFriday ? 600 : 400}>{day}</text>
            <rect x={x} y="28" width="56" height="140" rx="8" fill={PAPER} stroke={isFriday ? INK : "var(--border)"} strokeWidth={isFriday ? 1.5 : 1} />
            {blocks[column].map(([y, height]) => <rect key={y} x={x + 5} y={y} width="46" height={height} rx="4" fill={FAINT} />)}
          </g>
        );
      })}
      <rect x="257" y="140" width="46" height="23" rx="4" fill={INK} />
      <text x="280" y="156" textAnchor="middle" fill={PAPER} fontWeight="600">16:55</text>
    </Art>
  );
}

function Restart() {
  return (
    <Art>
      {[40, 80, 120, 160].map((y) => <path key={y} d={`M12 ${y}H308`} stroke="var(--border)" />)}
      <path d="M12 74l14-22 12 30 13-42 14 34 12-20 14 26 13-44 14 36 12-18 14 24 13-38 14 30 13-12" fill="none" stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M184 58l4 98c1 3 3 4 6 4H308" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path d="M186 44V172" stroke={GREY} strokeDasharray="3 5" />
      <circle cx="186" cy="26" r="17" fill={PAPER} stroke={SOFT} />
      <path d="M193 26a7 7 0 1 1-2.2-5.1M191.6 16.5v5h-5" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </Art>
  );
}

function Todo({ locale }: { locale: Locale }) {
  return (
    <Art>
      <rect x="12" y="34" width="150" height="40" rx="8" fill={PAPER} stroke={SOFT} />
      <text x="26" y="59" fill={INK} fontWeight="600">{locale === "vi" ? "TODO: qua Tết sửa" : "TODO: next sprint"}</text>
      <path d="M24 74V122" stroke={INK} strokeWidth="2" />
      <path d="M24 122H296" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      {range(12).map((month) => {
        const x = 24 + (month * 272) / 11;
        return (
          <g key={month}>
            <circle cx={x} cy="122" r={month === 0 || month === 11 ? 5 : 3} fill={month === 0 || month === 11 ? INK : PAPER} stroke={INK} strokeWidth="1.5" />
            <text x={x} y="148" textAnchor="middle" fill={month === 0 || month === 11 ? INK : GREY}>{month + 1}</text>
          </g>
        );
      })}
    </Art>
  );
}

function Meeting() {
  const seats = [[92, 34], [137, 24], [183, 24], [228, 34], [92, 146], [137, 156], [183, 156], [228, 146]];
  return (
    <Art>
      {seats.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="14" fill={FAINT} stroke={SOFT} />)}
      <rect x="58" y="54" width="204" height="72" rx="36" fill={PAPER} stroke={SOFT} />
      <text x="116" y="95" textAnchor="middle" fontSize="16" fontWeight="600" textDecoration="line-through">30s</text>
      <path d="M145 90h26m-7-6 7 6-7 6" fill="none" stroke={GREY} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <text x="202" y="95" textAnchor="middle" fontSize="16" fontWeight="600" fill={INK}>60s</text>
    </Art>
  );
}

function Midnight() {
  return (
    <Art>
      <path d="M288 22a16 16 0 1 0 14 24 13 13 0 0 1-14-24z" fill={SOFT} />
      <path d="M40 180V20a8 8 0 0 1 8-8h188a8 8 0 0 1 8 8v160" fill={PAPER} stroke={SOFT} />
      {range(24).map((cell) => {
        const x = 54 + (cell % 6) * 30;
        const y = 26 + Math.floor(cell / 6) * 38;
        return cell === 15 ? null : <rect key={cell} x={x} y={y} width="22" height="26" rx="3" fill={FAINT} />;
      })}
      <rect x="138" y="98" width="34" height="34" rx="4" fill={PAPER} stroke={INK} strokeWidth="2" />
      <circle cx="151" cy="112" r="4.5" fill={INK} />
      <path d="M143 131c0-8 4-12 8-12s8 4 8 12zM160 128h8l3-9" fill={INK} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
    </Art>
  );
}

function Lgtm({ locale }: { locale: Locale }) {
  const widths = [150, 118, 168, 132, 96, 156, 110];
  return (
    <Art>
      {widths.map((width, row) => {
        const y = 14 + row * 24;
        const isRead = row < 3;
        return (
          <g key={row} opacity={isRead ? 1 : 0.85 - (row - 3) * 0.22}>
            <rect x="14" y={y} width="14" height="14" rx="4" fill={isRead ? INK : PAPER} stroke={isRead ? INK : SOFT} />
            {isRead && <path d={`M${17.5} ${y + 7.5}l2.6 2.6 4.6-5.2`} fill="none" stroke={PAPER} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
            <Bar x={40} y={y + 3} width={width} fill={isRead ? INK : SOFT} />
          </g>
        );
      })}
      <text x="306" y="25" textAnchor="end" fill={INK} fontWeight="600">{locale === "vi" ? "3 / 38 file" : "3 / 38 files"}</text>
    </Art>
  );
}

function Works({ locale }: { locale: Locale }) {
  return (
    <Art>
      <rect x="26" y="34" width="116" height="76" rx="8" fill={PAPER} stroke={INK} strokeWidth="2" />
      <path d="M12 118h144l-8 10H20z" fill={INK} />
      <path d="M68 73l11 11 22-24" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <text x="84" y="158" textAnchor="middle" fill={INK}>{locale === "vi" ? "máy em" : "my machine"}</text>
      {[34, 66, 98].map((y) => (
        <g key={y}>
          <rect x="190" y={y} width="112" height="26" rx="6" fill={PAPER} stroke={SOFT} strokeWidth="1.5" />
          <path d={`M201 ${y + 9}l8 8m0-8l-8 8`} stroke={GREY} strokeWidth="2" strokeLinecap="round" />
          <Bar x={222} y={y + 9} width={66} fill={FAINT} />
        </g>
      ))}
      <text x="246" y="158" textAnchor="middle">production</text>
    </Art>
  );
}

function LinkedIn({ locale }: { locale: Locale }) {
  return (
    <Art>
      <path d="M52 40a20 20 0 1 0 18 30 16 16 0 0 1-18-30z" fill={SOFT} />
      <path d="M100 180V26a18 18 0 0 1 18-18h84a18 18 0 0 1 18 18v154" fill={PAPER} stroke={INK} strokeWidth="2" />
      <text x="160" y="32" textAnchor="middle" fill={INK} fontWeight="600">23:08</text>
      <rect x="112" y="46" width="96" height="30" rx="6" fill={FAINT} />
      <circle cx="134" cy="76" r="14" fill={SOFT} stroke={PAPER} strokeWidth="3" />
      <Bar x={114} y={100} width={64} fill={INK} />
      <Bar x={114} y={114} width={88} fill={FAINT} />
      <text x="114" y="148" fill={INK}>{locale === "vi" ? "Tìm việc" : "Job alerts"}</text>
      <rect x="178" y="137" width="28" height="15" rx="7.5" fill={SOFT} />
      <circle cx="186" cy="144.5" r="5" fill={PAPER} />
    </Art>
  );
}

function Where({ locale }: { locale: Locale }) {
  const name = locale === "vi" ? "Nguyễn Văn A" : "John Smith";
  return (
    <Art>
      <rect x="12" y="12" width="296" height="190" rx="10" fill={PAPER} stroke={SOFT} />
      <text x="30" y="34">id</text>
      <text x="92" y="34">name</text>
      <text x="224" y="34">email</text>
      {range(5).map((row) => {
        const y = 44 + row * 29;
        return (
          <g key={row}>
            <path d={`M12 ${y}H308`} stroke="var(--border)" />
            <text x="30" y={y + 19}>{1041 + row}</text>
            <text x="92" y={y + 19} fill={INK} fontWeight="600">{name}</text>
            <Bar x={224} y={y + 11} width={[62, 48, 70, 54, 60][row]} fill={FAINT} />
          </g>
        );
      })}
    </Art>
  );
}

function Ai({ locale }: { locale: Locale }) {
  const ask = locale === "vi" ? "Sao chỗ này lại viết thế em?" : "Why is it written this way?";
  return (
    <Art>
      <Tick x={16} y={20} />
      <text x="36" y="25" fill={INK}>{locale === "vi" ? "214 test xanh" : "214 tests passed"}</text>
      <path d="M12 40H308" stroke="var(--border)" />
      <circle cx="26" cy="78" r="13" fill={FAINT} stroke={SOFT} />
      <rect x="48" y="58" width="196" height="40" rx="14" fill={FAINT} />
      <text x="64" y="82" fill={INK}>{ask}</text>
      <rect x="224" y="116" width="84" height="40" rx="14" fill={INK} />
      {[250, 266, 282].map((x) => <circle key={x} cx={x} cy="136" r="4" fill={PAPER} />)}
    </Art>
  );
}

function Interview({ locale }: { locale: Locale }) {
  return (
    <Art>
      <path d="M26 22h84a12 12 0 0 1 12 12v44a12 12 0 0 1-12 12H56l-16 16V90H26a12 12 0 0 1-12-12V34a12 12 0 0 1 12-12z" fill={PAPER} stroke={SOFT} />
      <text x="68" y="62" textAnchor="middle" fontSize="16" fontWeight="600">{locale === "vi" ? "Ừm…" : "Um…"}</text>
      <path d="M76 124c30 34 66 30 92 8" fill="none" stroke={GREY} strokeWidth="1.5" strokeDasharray="3 6" strokeLinecap="round" />
      <path d="M186 10h108a12 12 0 0 1 12 12v76a12 12 0 0 1-12 12h-62l-16 16v-16h-30a12 12 0 0 1-12-12V22a12 12 0 0 1 12-12z" fill={PAPER} stroke={INK} strokeWidth="2" />
      {[100, 84, 96, 58].map((width, row) => <Bar key={row} x={190} y={28 + row * 19} width={width} fill={INK} />)}
      <rect x="190" y="136" width="34" height="34" rx="8" fill={INK} />
      <text x="207" y="160" textAnchor="middle" fontSize="20" fontWeight="700" fill={PAPER}>P</text>
    </Art>
  );
}

function Delete({ locale }: { locale: Locale }) {
  const lines = [[0, 120], [16, 164], [32, 128], [32, 150], [32, 92], [16, 40], [0, 56]];
  return (
    <Art>
      {lines.map(([indent, width], row) => {
        const y = 12 + row * 24;
        return (
          <g key={row}>
            <rect x="12" y={y} width="296" height="22" fill={FAINT} opacity={0.75} rx="3" />
            <path d={`M22 ${y + 11}h8`} stroke={INK} strokeWidth="2" strokeLinecap="round" />
            <Bar x={44 + indent} y={y + 7} width={width} opacity={0.75} />
          </g>
        );
      })}
      <text x="296" y="32" textAnchor="end" fontSize="20" fontWeight="700" fill={INK}>−{formatCount(locale, 4812)}</text>
    </Art>
  );
}

// Màn mở: một nhánh git chưa có chữ, mười hai chỗ chờ.
export function OpenArt() {
  const rows = [150, 196, 118, 172, 204, 136, 188, 160, 112, 200, 144, 176];
  return (
    <svg viewBox="0 0 320 370" preserveAspectRatio="xMinYMin slice" aria-hidden className="block size-full">
      <path d="M24 18V348" stroke={INK} strokeWidth="2" />
      {rows.map((width, row) => {
        const y = 18 + row * 30;
        return (
          <g key={row}>
            <circle cx="24" cy={y} r="6" fill={row === 0 ? INK : PAPER} stroke={INK} strokeWidth="2" />
            <Bar x={48} y={y - 4} width={width} fill={row === 0 ? INK : FAINT} />
          </g>
        );
      })}
    </svg>
  );
}

const ARTS: Record<ItemId, (props: { locale: Locale }) => ReactNode> = {
  friday: Friday,
  restart: Restart,
  todo: Todo,
  meeting: Meeting,
  midnight: Midnight,
  lgtm: Lgtm,
  works: Works,
  linkedin: LinkedIn,
  where: Where,
  ai: Ai,
  interview: Interview,
  delete: Delete,
};

// Hình bị mép thẻ cắt chân (toà nhà, điện thoại, bảng dữ liệu) nằm sát đáy thẻ; hình còn lại đứng giữa chỗ trống.
export const BLEED_ARTS: ReadonlySet<ItemId> = new Set(["midnight", "linkedin", "where"]);

export function CardArt({ id, locale }: { id: ItemId; locale: Locale }) {
  const Item = ARTS[id];
  return <Item locale={locale} />;
}
