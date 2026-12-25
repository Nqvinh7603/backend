---
title: "Làm sao giữ quy tắc kiến trúc khi team lớn lên? Conway's law ảnh hưởng thế nào?"
level: senior
access: pro_only
order: 740
subtopic: architecture
tier: extended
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
  wrong:
    - "Trong lúc chờ sửa, vi phạm mới vẫn tiếp tục vào code, và 200 chỗ thường chẳng bao giờ sửa xong."
    - "Cảnh báo không làm fail build thì nhanh chóng bị bỏ qua, vi phạm mới vẫn vào."
    - "Reviewer là người nên sẽ sót; quy tắc cần được máy kiểm tra trong CI."
---

## Trả lời ngắn

**Biến quy tắc kiến trúc thành test chạy trong CI** (ArchUnit). **Conway's law**: hệ thống giống cách các đội làm việc, nên **module khớp với đội**.

```mermaid
flowchart TD
  R["Quy tắc kiến trúc"] --> T["Test ArchUnit, Modulith"]
  T --> C["Chạy trong CI"]
  C -->|"vi phạm"| X["Build đỏ, chặn merge"]
  C -->|"đạt"| M["Được merge"]
```

**3 ý phải nói:**

1. Quy tắc phải tự động trong CI.
2. Code cũ vi phạm nhiều: freeze cái cũ, chặn cái mới.
3. Module khớp với đội sở hữu nó.

## 1. Vì sao phải tự động?

Giống biển "cấm đỗ xe": có biển mà không có camera thì vẫn có người đỗ. Code review dễ sót, test trong CI thì không.

```java
@ArchTest static final ArchRule domainIsPure = noClasses()
    .that().resideInAPackage("..domain..")
    .should().dependOnClassesThat()
    .resideInAnyPackage("org.springframework..", "jakarta.persistence..");
// domain import JPA → build đỏ
```

## 2. Có những lớp bảo vệ nào, từ mạnh tới yếu?

1. **Build**: module `domain` không khai báo JPA, viết sai là không compile được.
2. **Visibility**: dùng package-private để giấu phần bên trong.
3. **Test kiến trúc** trong CI.
4. **ADR** (ghi lại quyết định kiến trúc và lý do) cho người mới hiểu vì sao.

## 3. Code cũ đã vi phạm 200 chỗ thì sao?

- Dùng **`FreezingArchRule`**: ghi nhận 200 chỗ cũ, **chỉ chặn vi phạm mới**, rồi giảm dần.
- Đừng đợi sửa hết mới bật: sẽ không bao giờ bật được.

## Câu hỏi nối tiếp

- **Conway's law áp vào thực tế thế nào?** Hai đội phải họp mỗi lần đổi API là ranh giới đang sai; tổ chức đội theo module mong muốn.
- **Fitness function là gì?** Test tự động cho cả tiêu chí như độ trễ, kích thước bundle.
- **Bẫy:** "Có tài liệu kiến trúc là đủ." Tài liệu không chặn được ai merge một import sai.
