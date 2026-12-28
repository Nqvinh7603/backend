---
title: "Khi nào dùng bảng quyết định và kiểm thử chuyển trạng thái để thiết kế test case?"
level: mid
access: pro
order: 220
subtopic: test-design
tags: [decision-table, state-transition, test-design, manual-testing]
related: [equivalence-partitioning-boundary-value, exploratory-testing-sessions]
quiz:
  question: "Đơn hàng có trạng thái Mới, Đã thanh toán, Đang giao, Hoàn tất, Đã huỷ. Ca test nào dễ bị bỏ sót nhất nếu chỉ test luồng đẹp?"
  options:
    - "Chuyển trái phép, ví dụ huỷ đơn đã hoàn tất hoặc giao đơn chưa thanh toán"
    - "Tạo đơn mới"
    - "Thanh toán đơn mới"
    - "Hoàn tất đơn đang giao"
  answer: 0
  why: "Luồng đẹp chỉ đi các chuyển hợp lệ. Kiểm thử chuyển trạng thái yêu cầu thử cả chuyển không được phép, nơi hay có lỗ hổng nghiệp vụ như hoàn tiền sai hay giao hàng chưa thu tiền."
  wrong:
    - "Tạo đơn là bước đầu của luồng đẹp, test nào cũng phải đi qua nên khó sót."
    - "Mới sang Đã thanh toán là chuyển hợp lệ nằm ngay trong luồng đẹp, nên đã được test."
    - "Đang giao sang Hoàn tất là bước cuối của luồng đẹp, nên đã được phủ."
---

## Trả lời ngắn

Bảng quyết định dùng khi kết quả tuỳ nhiều điều kiện kết hợp. Kiểm thử chuyển trạng thái dùng cho thứ có vòng đời, thử cả chuyển bị cấm.

| Thành viên Gold | Đơn từ 500k | Giảm |
|---|---|---|
| Có | Có | 15% |
| Có | Không | 5% |
| Không | Có | 10% |
| Không | Không | 0% |

**3 ý phải nói:**

1. Mỗi tổ hợp điều kiện một ca test.
2. Vẽ sơ đồ trạng thái trước khi viết ca.
3. Chuyển bị cấm cũng là ca test.

## 1. Bảng quyết định cho điều kiện kết hợp

Theo bảng trên, khách Gold mua 600.000 đồng phải trả 510.000. Code xét đơn trước nên tính 540.000:

```java
if (total >= 500_000) return 10;
if (gold) return 5;
return 0;
```

Khách Gold mua đơn nhỏ thì đúng, khách thường mua đơn lớn cũng đúng. Lỗi chỉ hiện khi hai điều kiện cùng xảy ra, và bảng quyết định buộc bạn viết ra dòng đó.

Hai điều kiện có/không cho 4 dòng, ba điều kiện cho 8. Bỏ tổ hợp không thể xảy ra, gộp những dòng mà một điều kiện không làm đổi kết quả.

## 2. Test chuyển trạng thái bị cấm

Cùng một nút Huỷ mà kết quả tuỳ trạng thái của đơn. Vẽ sơ đồ trạng thái trước rồi lấy ca test từ các mũi tên:

- Hợp lệ: Mới → Đã thanh toán → Đang giao → Hoàn tất, và Mới → Đã huỷ.
- Bị cấm: Hoàn tất → Đã huỷ, Mới → Đang giao.
- Lặp lại: bấm Thanh toán hai lần.

Nhóm bị cấm hay bị quên nhất. Màn hình ẩn nút Huỷ rồi thì vẫn nên gọi thẳng API huỷ, xem server có từ chối và trạng thái đơn có giữ nguyên không.

## Câu hỏi nối tiếp

- **Quá nhiều điều kiện thì sao?** Dùng pairwise testing: phủ mọi cặp giá trị, ít ca hơn nhiều.
- **Lấy danh sách trạng thái ở đâu?** Trong đặc tả. Đặc tả thiếu thì hỏi dev enum trạng thái trong code và cột trong DB.
- **Bẫy:** Chỉ test luồng đẹp thì không ai biết đơn chưa trả tiền vẫn giao được, cho tới khi kế toán đối soát.
