---
title: "Làm sao giữ quy tắc kiến trúc khi team lớn lên? Conway's law ảnh hưởng thế nào?"
level: senior
access: pro
order: 740
subtopic: architecture
tags: [architecture, archunit, conways-law]
posts: [kien-truc-layered-hexagonal-clean, kien-truc-phan-mem-thuc-dung-architectural-driver]
related: [hexagonal-ports-and-adapters, layered-architecture-entity-dto, architecture-tradeoffs-with-business]
quiz:
  question: "Codebase cũ đã có 200 chỗ vi phạm quy tắc \"domain không import JPA\". Cách đưa quy tắc vào CI mà page khuyên là gì?"
  options:
    - "Chưa bật kiểm tra cho tới khi sửa hết 200 chỗ"
    - "Bật kiểm tra nhưng chỉ cảnh báo, không bao giờ làm fail build"
    - "Freeze 200 vi phạm cũ, làm fail build với mọi vi phạm mới"
    - "Nhắc reviewer để ý kỹ hơn trong mỗi code review"
  answer: 2
  why: "Freeze vi phạm cũ cho phép bật quy tắc ngay mà vẫn chặn vi phạm mới. Đợi sửa hết thì quy tắc không bao giờ được bật, còn chỉ cảnh báo thì không ai để ý."
---

## Trả lời ngắn

**Biến quy tắc kiến trúc thành test chạy trong CI** (ArchUnit, Spring Modulith `verify()`) thay vì trông vào trí nhớ và code review. **Conway's law**: hệ thống phản chiếu cách tổ chức giao tiếp, nên **ranh giới module khớp ranh giới đội**.

```mermaid
flowchart TD
  R["Quy tắc kiến trúc"] --> T["Test ArchUnit, Modulith"]
  T --> C["Chạy trong CI"]
  C -->|"vi phạm"| X["Build đỏ, chặn merge"]
  C -->|"đạt"| M["Được merge"]
```

**3 ý phải nói:**

1. Quy tắc phải **tự động trong CI**; mạnh nhất là **build/compiler** (module domain không có JPA), rồi visibility, ArchUnit, lint, **ADR**.
2. Codebase cũ đã vi phạm đầy: **freeze vi phạm cũ**, chặn vi phạm mới.
3. **Conway's law**: ranh giới module **khớp ranh giới đội**, kèm ownership rõ.

## 1. Test kiến trúc trông thế nào?

```java
@AnalyzeClasses(packages = "com.shop")
class ArchitectureTest {
    @ArchTest static final ArchRule domainIsPure = noClasses()
        .that().resideInAPackage("..domain..")
        .should().dependOnClassesThat().resideInAnyPackage("org.springframework..", "jakarta.persistence..");

    @ArchTest static final ArchRule noCycles =
        slices().matching("com.shop.(*)..").should().beFreeOfCycles();
}
```

## 2. Có những lớp bảo vệ nào, từ mạnh tới yếu?

1. **Compiler/build**: module Gradle `domain` không khai báo Spring/JPA; vi phạm là không compile được.
2. **Visibility**: package-private + Java module `exports` giấu implementation.
3. **Test kiến trúc** (ArchUnit, Spring Modulith) trong CI.
4. **Lint/Sonar**, template project, checklist code review.
5. **Tài liệu**: ADR (Architecture Decision Record: bối cảnh, quyết định, hệ quả) để người mới hiểu **vì sao**, không chỉ **cái gì**.

## 3. Codebase cũ đã vi phạm đầy thì sao?

- **`FreezingArchRule`**: đóng băng vi phạm hiện có, **chỉ chặn vi phạm mới**, rồi giảm dần.
- Đưa quy tắc vào mà không chặn team: **cảnh báo trước, chặn sau**.

## 4. Conway's law ảnh hưởng thế nào?

- **Ba đội cùng sửa một module**: ranh giới mờ, merge conflict, phối hợp chậm.
- **Hai đội phải họp mỗi lần đổi API**: ranh giới đang sai chỗ.
- **Inverse Conway maneuver**: tổ chức đội theo kiến trúc mong muốn (đội theo bounded context) để hệ thống tự hình thành đúng hướng.
- **Đừng tách microservice nhiều hơn số đội** có thể sở hữu.

## Câu hỏi nối tiếp

- **Fitness function là gì?** Kiểm tra tự động cả đặc tính phi chức năng như latency, kích thước bundle (theo Building Evolutionary Architectures).
- **ADR viết gì?** Bối cảnh, các lựa chọn, quyết định, hệ quả; ngắn, lưu cùng repo.
- **Bẫy:** "Có tài liệu kiến trúc là đủ." Tài liệu không chặn được ai merge một import sai.
