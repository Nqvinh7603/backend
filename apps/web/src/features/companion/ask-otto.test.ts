import { describe, expect, it } from "vitest";
import { blocks, createSseParser, errorKey, historyFor, inlineTokens, type OttoMessage, outcomeError, plainText, remaining, type SseEvent, shownSources, sourceTopic } from "./ask-otto";

describe("createSseParser", () => {
  it("given events split across chunks, when fed, then emits each whole event once", () => {
    const events: SseEvent[] = [];
    const push = createSseParser((event) => events.push(event));
    push('event:sources\ndata:[{"title":"ACID","href":"/interview/db/acid/","locked":false}]\n\nevent:del');
    push('ta\ndata:{"t":"Xin "}\r\n\r\nevent:done\ndata:{"outcome":"OK"}\n');
    push("\n");
    expect(events.map((e) => e.event)).toEqual(["sources", "delta", "done"]);
    expect(JSON.parse(events[1].data)).toEqual({ t: "Xin " });
  });
});

describe("inlineTokens / blocks", () => {
  it("given internal and external links, when rendered, then only internal ones become links", () => {
    expect(inlineTokens("Xem [ACID](/interview/db/acid/) và [x](https://evil.example) hoặc [y](//evil.example)")).toEqual([
      { kind: "text", text: "Xem " },
      { kind: "link", text: "ACID", href: "/interview/db/acid/" },
      { kind: "text", text: " và " },
      { kind: "text", text: "x" },
      { kind: "text", text: " hoặc " },
      { kind: "text", text: "y" },
    ]);
  });

  it("given code, bold and a list, when split, then paragraphs and list items come back", () => {
    const result = blocks("Dùng `@Transactional` **đúng chỗ**.\n\n- một\n- hai");
    expect(result[0]).toEqual({ kind: "p", inline: [{ kind: "text", text: "Dùng " }, { kind: "code", text: "@Transactional" }, { kind: "text", text: " " }, { kind: "bold", text: "đúng chỗ" }, { kind: "text", text: "." }] });
    expect(result[1]).toEqual({ kind: "ul", items: [[{ kind: "text", text: "một" }], [{ kind: "text", text: "hai" }]] });
  });

  it("given HTML in the answer, when rendered, then it stays plain text", () => {
    expect(inlineTokens("<img src=x onerror=alert(1)>")).toEqual([{ kind: "text", text: "<img src=x onerror=alert(1)>" }]);
  });
});

describe("historyFor", () => {
  it("given more than six finished messages and failed ones, when sent, then only the last six good ones", () => {
    const messages: OttoMessage[] = Array.from({ length: 10 }, (_, i) => ({ id: i, role: i % 2 ? "assistant" : "user", text: `m${i}` }));
    messages.push({ id: 10, role: "user", text: "lỗi" }, { id: 11, role: "assistant", text: "", error: "failed" }, { id: 12, role: "assistant", text: "…", streaming: true });
    expect(historyFor(messages).map((m) => m.text)).toEqual(["m5", "m6", "m7", "m8", "m9", "lỗi"]);
  });
});

describe("errors and quota", () => {
  it("given API codes, when mapped, then the chat shows the right message", () => {
    expect(errorKey(429, "otto_quota")).toBe("quota");
    expect(errorKey(429, "ai_rate_limited")).toBe("rate");
    expect(errorKey(403, "otto_warned")).toBe("warned");
    expect(errorKey(403, "otto_locked")).toBe("locked");
    expect(errorKey(503, "ai_paused")).toBe("paused");
    expect(errorKey(401)).toBe("signIn");
    expect(errorKey(500)).toBe("failed");
    expect(outcomeError("OK")).toBeUndefined();
    expect(outcomeError("REFUSED")).toBe("refused");
    expect(remaining(6, 5)).toBe(0);
  });

  it("given an answer with links, when copied, then Markdown becomes plain text with full URLs", () => {
    expect(plainText("Xem **[ACID](/interview/db/acid/)** và `x`", "https://steelreed.com")).toBe("Xem ACID (https://steelreed.com/interview/db/acid/) và x");
  });
});

describe("sources under an answer", () => {
  const source = (n: number) => ({ title: `Q${n}`, href: `/interview/java-core/q${n}/`, locked: false });

  it("given five sources with a duplicate, when shown, then at most three distinct ones in order", () => {
    expect(shownSources([source(1), source(1), source(2), source(3), source(4)]).map((s) => s.title)).toEqual(["Q1", "Q2", "Q3"]);
  });

  it("given no sources (site question or weak matches), when shown, then nothing renders", () => {
    expect(shownSources(undefined)).toEqual([]);
    expect(shownSources([])).toEqual([]);
  });

  it("given an interview link in vi or en, when read, then its topic; other links give empty", () => {
    expect(sourceTopic("/interview/spring-core/tx/")).toBe("spring-core");
    expect(sourceTopic("/en/interview/sql/joins/")).toBe("sql");
    expect(sourceTopic("/pro/")).toBe("");
  });
});
