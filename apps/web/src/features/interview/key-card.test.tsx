import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { KeyCard } from "./key-card";

const html = `<p>Câu chốt.</p><figure class="diagram">hình</figure><p><strong>3 ý phải nói:</strong></p><ol><li>Một</li><li>Hai</li><li>Ba</li></ol>`;

describe("KeyCard", () => {
  it("đặt 3 ý trước hình, để điện thoại không phải cuộn qua sơ đồ", () => {
    const out = renderToStaticMarkup(<KeyCard locale="vi" topic="sql" slug="khong-co-tinh-huong" html={html} />);
    expect(out.indexOf("Câu chốt")).toBeLessThan(out.indexOf("Một"));
    expect(out.indexOf("Ba")).toBeLessThan(out.indexOf("hình"));
    expect(out).toContain('id="answer-short"');
  });

  it("câu có tình huống: mỗi ý là một nút, ý đầu đang chọn", () => {
    const out = renderToStaticMarkup(<KeyCard locale="vi" topic="messaging-kafka" slug="why-message-broker" html={html} />);
    expect(out.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(out.match(/aria-pressed="false"/g)).toHaveLength(2);
  });

  it("đáp án lệch khuôn vẫn hiện nguyên khối", () => {
    expect(renderToStaticMarkup(<KeyCard locale="vi" topic="sql" slug="x" html="<p>Chỉ một đoạn.</p>" />)).toContain("Chỉ một đoạn.");
  });
});
