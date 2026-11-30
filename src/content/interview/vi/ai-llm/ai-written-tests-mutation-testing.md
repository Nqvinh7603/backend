---
title: "Test do AI viết đều xanh: làm sao biết các test đó có giá trị?"
level: mid
access: free
order: 710
subtopic: ai-written-code
tags: [testing, mutation-testing, ai-generated-code]
posts: [duyet-code-ai-viet, unit-test-junit-5-va-mockito]
related: [reviewing-ai-generated-pr]
---

## Trả lời ngắn

Dùng **mutation testing**: công cụ (Java là **PIT**) **sửa nhỏ code**, ví dụ đổi `>` thành `>=` hoặc bỏ một lời gọi, rồi chạy lại test. Test vẫn xanh nghĩa là **"mutant sống sót"**: test không kiểm hành vi đó. **Tỉ lệ mutant bị giết** trung thực hơn độ phủ dòng, nhất là với test do AI viết, vốn hay **assert lại đúng thứ mock trả về**.

## 1. Dấu hiệu test yếu?

- **Assert giá trị lấy từ chính mock**.
- Chỉ `verify` method được gọi, **không kiểm kết quả**.
- **Không có ca biên**: 0, âm, rỗng, trùng.
- **Không có ca lỗi**.

Độ phủ dòng **100%** vẫn có thể không có assert nào bắt lỗi.

## 2. Cấu hình PIT thế nào?

```xml
<plugin>
  <groupId>org.pitest</groupId>
  <artifactId>pitest-maven</artifactId>
  <version>${pitest.version}</version>
  <dependencies>
    <dependency>
      <groupId>org.pitest</groupId>
      <artifactId>pitest-junit5-plugin</artifactId>
      <version>${pitest-junit5.version}</version>
    </dependency>
  </dependencies>
  <configuration>
    <targetClasses><param>com.shop.refund.*</param></targetClasses>
    <mutationThreshold>70</mutationThreshold>
  </configuration>
</plugin>
```

Chạy cho **gói quan trọng** hoặc **phần code đổi**, không cho toàn repo mỗi PR (chậm).

## 3. Ngăn test "suy ra từ code" thế nào?

- Viết test **theo đặc tả** (Given/When/Then) **trước** khi để AI cài đặt.
- Test do **cùng agent** viết sau khi code có thể **kiểm lại chính lỗi của nó**: code sai, test khẳng định cái sai đó là đúng.

## Tóm tắt

- Mutation testing: sửa code, test phải đỏ.
- Mutant sống = hành vi không được kiểm.
- Độ phủ dòng không đo chất lượng assert.
- Test theo đặc tả có trước code AI viết.

## Câu hỏi nối tiếp

- **Ngưỡng bao nhiêu là đủ?** Đặt theo gói: logic tiền, quyền cao hơn; mục tiêu là không để mutant quan trọng sống, không phải một con số chung.
- **Chạy PIT mỗi PR có chậm không?** Có nếu toàn repo; giới hạn theo phần code đổi (chế độ incremental/`scmMutationCoverage`).
- **Bẫy:** "Độ phủ 100% nghĩa là test tốt." Có thể không assert gì hữu ích.

::::deep[Một ví dụ mutant sống sót]
```java
boolean refundable(Order o) { return o.ageDays() <= 14; }
// test AI viết: assertTrue(refundable(orderAged(3)));
```
PIT đổi `<=` thành `<`: test vẫn xanh vì 3 < 14. Mutant sống chỉ ra **ca biên 14 ngày chưa được kiểm**. Thêm `assertTrue(refundable(orderAged(14)))` và `assertFalse(refundable(orderAged(15)))` là giết được. Đây đúng là loại lỗi lệch một đơn vị mà test "happy path" bỏ sót.
::::
