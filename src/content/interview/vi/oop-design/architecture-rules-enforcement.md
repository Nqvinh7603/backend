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
  question: "Codebase cũ đã có 200 chỗ vi phạm quy tắc \"domain không import JPA\". Nên đưa quy tắc này vào CI thế nào?"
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

Viết quy tắc thành test ArchUnit chạy trong CI để chặn merge. Theo Conway's law, hệ thống thường giống cách các đội trao đổi với nhau.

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

## 1. ArchUnit chặn import JPA trong package domain

PR sửa 40 file, trong đó có một dòng `import jakarta.persistence.Entity` lọt vào package `domain`. Reviewer đang tập trung vào logic nên rất dễ bỏ qua. Test dưới đây đọc bytecode, thấy phụ thuộc đó và làm build đỏ:

```java
@ArchTest static final ArchRule domainIsPure = noClasses()
    .that().resideInAPackage("..domain..")
    .should().dependOnClassesThat()
    .resideInAnyPackage("org.springframework..", "jakarta.persistence..");
// domain import JPA → build đỏ
```

## 2. Tách module build để vi phạm không compile được

Nếu `domain` là một module Maven riêng và không khai báo JPA, dòng import kia báo lỗi ngay trên máy người viết. Đây là lớp chặn mạnh nhất. Trong cùng một module thì để class nội bộ ở package-private, package khác sẽ không gọi được.

## 3. `FreezingArchRule` cho 200 vi phạm có sẵn

Đợi sửa hết 200 chỗ rồi mới bật quy tắc thì trong lúc đó vi phạm mới vẫn vào. Bọc quy tắc bằng `FreezingArchRule.freeze(...)`: lần chạy đầu ghi 200 chỗ cũ vào file, các lần sau chỉ báo lỗi khi có vi phạm mới. Commit file đó vào git; sửa xong chỗ nào thì ArchUnit tự bỏ chỗ đó.

## 4. Conway's law và ranh giới module

Hai đội cùng sửa một module sẽ phải chờ nhau review, nên giao mỗi module cho một đội. Nếu lần nào đổi API hai đội cũng phải họp, hãy xem lại ranh giới module hoặc cách chia đội.

## Câu hỏi nối tiếp

- **Fitness function là gì?** Test tự động cho một tiêu chí kiến trúc, gồm cả độ trễ hay kích thước bundle.
- **ADR dùng để làm gì?** Ghi quyết định kiến trúc và lý do, để người mới hiểu vì sao có quy tắc.
- **Bẫy:** Chỉ viết quy tắc trong tài liệu thì import sai vẫn được merge.
