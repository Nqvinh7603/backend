import type { ReactNode } from "react";
import type { Locale } from "@/lib/i18n";
import "./stage-specimen.css";

// Thứ người học tự làm ra ở cuối mỗi chặng, vẽ đúng như nó hiện ra ngoài đời: ván đoán số trong terminal, Sổ chi tiêu báo lỗi,
// bảng kết quả SQL, câu trả lời của API, các bước GitHub Actions, đoạn kể dự án. Chữ và số lấy nguyên từ bài học của chặng
// (du-an-doan-so, du-an-so-chi-tieu, so-on-sql-va-git, du-an-api-so-chi-tieu, github-actions, ke-ve-du-an); đổi bài thì đổi ở đây.
// Chỉ minh hoạ: ẩn với trình đọc màn hình, vì outcome của chặng đã nói cùng ý.
export function StageSpecimen({ locale, stageId, className }: { locale: Locale; stageId: string; className?: string }) {
  const draw = DRAWINGS[stageId];
  if (!draw) return null;
  return (
    <div className={className ? `spec ${className}` : "spec"} data-kind={stageId} aria-hidden="true">
      {draw(locale)}
    </div>
  );
}

const pick = <T,>(locale: Locale, vi: T, en: T) => (locale === "vi" ? vi : en);

const DRAWINGS: Record<string, (locale: Locale) => ReactNode> = {
  "java-co-ban": (locale) => <Terminal lines={pick(locale, ["> 50", "Thấp quá", "> 75", "Cao quá", "> 63", "Đúng rồi, 3 lượt"], ["> 50", "Too low", "> 75", "Too high", "> 63", "Correct, 3 turns"])} />,
  oop: (locale) => (
    <Terminal
      lines={pick(
        locale,
        ["> add 2026-12-01 FOOD 45000 Phở bò", "Đã ghi: Phở bò", "> add 2026-02-30 FOOD 50000 Bún chả", "! Không ghi được: Invalid date 'FEBRUARY 30'"],
        ["> add 2026-12-01 FOOD 45000 Pho", "Saved: Pho", "> add 2026-02-30 FOOD 50000 Bun cha", "! Could not save: Invalid date 'FEBRUARY 30'"],
      )}
    />
  ),
  "sql-va-git": () => (
    <div className="spec-sheet">
      <p className="spec-head">SELECT c.name, SUM(e.amount) …</p>
      <table>
        <thead>
          <tr>
            <th>name</th>
            <th>total</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([name, total]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ),
  "web-spring": () => (
    <div className="spec-sheet">
      <p className="spec-head">
        <b>GET</b> /api/reports/monthly?month=2026-12
      </p>
      <pre>
        <span className="spec-ok">200 OK</span>
        {`\n{ "month": "2026-12", "total": 94000,\n  "categories": [\n    { "name": "Food", "total": 60000 },\n    { "name": "Coffee", "total": 29000 },\n    …`}
      </pre>
    </div>
  ),
  "len-mang": () => (
    <div className="spec-sheet">
      <p className="spec-head">git push</p>
      <ol className="spec-jobs">
        {["test", "image", "deploy"].map((job) => (
          <li key={job}>
            <svg viewBox="0 0 16 16" className="spec-tick">
              <path d="m4.5 8.2 2.4 2.4 4.6-5" />
            </svg>
            {job}
          </li>
        ))}
      </ol>
      <pre>{`curl https://expenses.example.com/actuator/health\n{"status":"UP"}`}</pre>
    </div>
  ),
  "phong-van": (locale) => (
    <div className="spec-talk">
      <p>{pick(locale, "Em kể một lỗi em nhớ nhất trong dự án đi.", "Tell me about the bug you remember best.")}</p>
      <p>{pick(locale, "Trang danh sách gửi 5 câu SQL cho một lần mở. Em bật log SQL, thấy mỗi nhóm chi tốn thêm một câu. Sửa xong đếm lại còn 2.", "Opening the list sent 5 SQL queries. I turned on SQL logging and saw one extra for each category. After the fix I counted again: 2.")}</p>
    </div>
  ),
};

const ROWS = [
  ["Nhà ở", "3612000"],
  ["Ăn uống", "630000"],
  ["Đi lại", "480000"],
  ["Giải trí", "345000"],
] as const;

// Dòng bắt đầu bằng ">" là người gõ, "!" là chương trình báo lỗi.
function Terminal({ lines }: { lines: string[] }) {
  return (
    <div className="spec-term">
      {lines.map((line, index) => (
        <p key={index} data-kind={line.startsWith(">") ? "in" : line.startsWith("!") ? "error" : undefined}>
          {line.replace(/^[>!] /, "")}
        </p>
      ))}
    </div>
  );
}
