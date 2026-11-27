---
title: "Test do AI viết đều xanh: làm sao biết các test đó có giá trị?"
level: mid
access: free
order: 110
tags: [testing, mutation-testing, ai-generated-code]
posts: [duyet-code-ai-viet, unit-test-junit-5-va-mockito]
related: [reviewing-ai-generated-pr]
---

## Trả lời ngắn

Dùng mutation testing: công cụ (ở Java là PIT) sửa nhỏ code, ví dụ đổi `>` thành `>=` hoặc bỏ một lời gọi, rồi chạy lại test. Test vẫn xanh nghĩa là "mutant sống sót": test không kiểm hành vi đó. Tỉ lệ mutant bị giết trung thực hơn độ phủ dòng, nhất là với test do AI viết, vốn hay assert lại đúng thứ mock trả về.

## Giải thích sâu

- Dấu hiệu test yếu: assert giá trị lấy từ chính mock; chỉ `verify` method được gọi mà không kiểm kết quả; không có ca biên (0, âm, rỗng, trùng); không có ca lỗi.
- Độ phủ dòng 100% vẫn có thể không có assert nào bắt lỗi.
- Chạy PIT cho gói quan trọng hoặc theo phần code đổi, không cho toàn repo mỗi PR (chậm).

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

- Bổ sung: viết test theo đặc tả (Given/When/Then) trước khi để AI cài đặt, để test không suy ra từ code.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Ngưỡng bao nhiêu là đủ?" → đặt theo gói: logic tiền, quyền cao hơn; mục tiêu là không để mutant quan trọng sống, không phải một con số chung.
- Ý ghi điểm: giải thích vì sao test do cùng agent viết có thể kiểm lại chính lỗi của nó.
