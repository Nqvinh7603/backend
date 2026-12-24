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

**Bảng quyết định** cho logic **nhiều điều kiện kết hợp**. **Chuyển trạng thái** cho đối tượng có **vòng đời**: thử cả chuyển hợp lệ và **bị cấm**.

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

## 1. Bảng quyết định

Như bảng giá vé xem phim: người lớn hay trẻ em, ngày thường hay cuối tuần; mỗi ô một giá. 2 điều kiện có 4 tổ hợp, 3 điều kiện có 8. Tổ hợp không thể xảy ra thì bỏ; điều kiện không đổi kết quả thì gộp.

## 2. Chuyển trạng thái

Với đơn hàng, liệt kê:

- Hợp lệ: Mới → Đã thanh toán → Đang giao → Hoàn tất; Mới → Đã huỷ.
- Bị cấm: Hoàn tất → Đã huỷ, Mới → Đang giao.
- Lặp: bấm Thanh toán hai lần.

## Câu hỏi nối tiếp

- **Quá nhiều điều kiện?** Dùng pairwise testing: phủ mọi cặp giá trị với ít ca hơn nhiều.
- **Lấy trạng thái từ đâu?** Đặc tả, hoặc hỏi dev enum trạng thái trong code và DB.
- **Bẫy:** chỉ test luồng đẹp. Lỗi tiền bạc thường nằm ở chuyển trạng thái lẽ ra phải bị chặn.
