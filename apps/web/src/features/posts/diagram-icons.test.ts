import { describe, expect, it } from "vitest";
import { iconFor, withIcons } from "./diagram-icons";

describe("diagram icons", () => {
  it("Given a node named after a technology, Then it gets that logo", () => {
    expect(iconFor("Kafka")).toBe("logos:kafka-icon");
    expect(iconFor("Redis cache")).toBe("logos:redis");
    expect(iconFor("RDS: private subnet")).toBe("logos:aws-rds");
    expect(iconFor("Spring Boot app")).toBe("logos:spring-icon");
    expect(iconFor("Client")).toBe("lucide:monitor-smartphone");
  });

  it("Given a step that only mentions a technology, Then it stays a box", () => {
    expect(iconFor("Ghi vào Redis")).toBeUndefined();
    expect(iconFor("Gửi message vào Kafka rồi commit offset sau khi xử lý xong toàn bộ")).toBeUndefined();
    expect(iconFor("Internet gateway")).toBe("logos:aws-vpc");
    expect(iconFor("Internet")).toBe("lucide:globe");
  });

  it("Given a flowchart, When nodes match, Then only their first definition becomes an icon node", () => {
    const out = withIcons('flowchart LR\n  C["Client"] --> K["Kafka"]\n  K --> W["Ghi vào DB"]\n  K --> C');
    expect(out).toContain('C@{ icon: "lucide:monitor-smartphone", form: "rounded", label: "Client"');
    expect(out).toContain('K@{ icon: "logos:kafka-icon"');
    expect(out).toContain('W["Ghi vào DB"]');
    expect(out).toContain("K --> C");
  });

  it("Given a sequence diagram, Then it is left untouched", () => {
    const source = "sequenceDiagram\n  Client->>Kafka: send";
    expect(withIcons(source)).toBe(source);
  });
});

describe("diagram icons: subgraphs", () => {
  it("Given a subgraph titled like a technology, Then the title stays a subgraph", () => {
    const out = withIcons('flowchart TB\n  subgraph B["Kafka"]\n    Q["Redis"]\n  end');
    expect(out).toContain('subgraph B["Kafka"]');
    expect(out).toContain('Q@{ icon: "logos:redis"');
  });
});
