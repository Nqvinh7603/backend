---
title: "Sổ ôn: Java cơ bản"
goal: Nhắc lại cả chặng trong mười phút và tìm ra chỗ còn hổng.
minutes: 10
kind: sheet
---

Lấy tay che cột bên phải của bảng dưới, nhìn tên khái niệm ở cột trái và giải thích thành lời. Khái niệm nào chưa giải thích được thì mở đúng bài đó ra xem lại, không cần đọc lại các bài khác.

## Bảng tóm tắt các khái niệm Java cơ bản

| Khái niệm | Cần nhớ |
| --- | --- |
| [Chương trình](https://steelreed.com/learn/chuong-trinh-dau-tien/) | Trình biên dịch kiểm tra cả file, dịch ra bytecode, JVM chạy bytecode. |
| [Biến](https://steelreed.com/learn/bien-va-kieu-du-lieu/) | Một chỗ có tên trong bộ nhớ, giữ một giá trị. Dấu `=` tính vế phải trước, rồi cất vào vế trái. |
| [Kiểu dữ liệu](https://steelreed.com/learn/bien-va-kieu-du-lieu/) | `int`, `long` cho số nguyên, `double` cho số thập phân (lưu gần đúng), `boolean` cho đúng hoặc sai, `String` cho chữ. |
| [Đầu vào](https://steelreed.com/learn/nhap-va-tinh/) | Luôn là chữ. Muốn tính thì đổi bằng `Integer.parseInt`. |
| [if](https://steelreed.com/learn/re-nhanh-if/) | Xét từ trên xuống, dừng ở điều kiện đúng đầu tiên. |
| [switch](https://steelreed.com/learn/chon-voi-switch/) | So một giá trị với vài giá trị cố định, cho ra một kết quả. |
| [for](https://steelreed.com/learn/vong-lap-for/) | Lặp khi biết trước số lần. Hết vòng lặp thì không dùng được biến đếm nữa. |
| [while](https://steelreed.com/learn/vong-lap-while/) | Lặp chừng nào điều kiện còn đúng. Điều kiện chỉ được xét trước mỗi vòng. |
| [Hàm](https://steelreed.com/learn/ham/) | Đoạn code có tên: nhận tham số, trả kết quả bằng `return`. |
| [Mảng](https://steelreed.com/learn/mang/) | Dãy ô cùng kiểu, số ô cố định, ô đầu tiên mang số 0. |
| [Chuỗi](https://steelreed.com/learn/chuoi/) | Không sửa được. Hàm như `strip` trả về một chuỗi mới. |

## Ví dụ kết hợp hàm, switch, mảng, for và if

Quán bán ly cỡ S, M, L, giá gốc 30.000, cỡ lớn hơn thì cộng thêm tiền. Đoạn code tính giá từng ly và tổng tiền, có dùng hàm, `switch`, mảng, `for` và `if`. Đoán xem nó in ra gì rồi hãy nhìn xuống.

```java run
int feeFor(String size) {
    return switch (size) {
        case "S" -> 0;
        case "M" -> 5_000;
        default -> 10_000;
    };
}

void main() {
    String[] sizes = {"S", "M", "L"};
    int total = 0;
    for (int i = 0; i < sizes.length; i++) {
        int price = 30_000 + feeFor(sizes[i]);
        if (price >= 40_000) {
            IO.println("Ly lớn: " + price);
        }
        total = total + price;
    }
    IO.println("Tổng: " + total);
}
```

```output
Ly lớn: 40000
Tổng: 105000
```

## Sáu lỗi Java người mới hay mắc

| Bạn viết | Kết quả | Nên viết |
| --- | --- | --- |
| `7 / 2` | Ra `3`, phần lẻ bị bỏ | `7.0 / 2` |
| `"Tổng: " + 2 + 3` | Ra `Tổng: 23` | `"Tổng: " + (2 + 3)` |
| `name == "Lan"` | So hai chuỗi có phải cùng một object không, dễ sai | `name.equals("Lan")` |
| `i <= a.length` | Đọc quá ô cuối của mảng, chương trình báo lỗi lúc chạy | `i < a.length` |
| `text.strip();` | Kết quả bị bỏ đi, `text` vẫn như cũ | `text = text.strip();` |
| Tính bằng `int` ra số trên 2,1 tỷ | Tràn số: kết quả sai, thường thành số âm, không báo lỗi | Tính bằng `long` |

## Câu hỏi ôn tập Java cơ bản

Trả lời thành tiếng trước, rồi mới mở đáp án ra so.

::::deep[Vì sao thiếu một dấu chấm phẩy thì cả chương trình không chạy, kể cả các dòng phía trên?]
Trình biên dịch kiểm tra cả file trước khi chạy. Còn một lỗi thì chưa có bytecode, nên JVM chưa có gì để chạy.
::::

::::deep[Hàm đổi giá trị của tham số `int`. Biến ở nơi gọi có đổi theo không?]
Không. Lúc gọi, giá trị được chép sang ngăn nhớ mới của hàm. Hàm sửa bản chép, và ngăn đó bị bỏ khi hàm xong.
::::

::::deep[Khi nào bạn chọn `while` mà không chọn `for`?]
Khi không biết trước số lần lặp, chỉ biết điều kiện để lặp tiếp. Ví dụ hỏi lại tới khi người dùng gõ số hợp lệ.
::::

::::deep[Lỗi biên dịch và lỗi lúc chạy khác nhau chỗ nào?]
Lỗi biên dịch là code sai luật Java, chương trình chưa chạy dòng nào. Lỗi lúc chạy là code đúng luật nhưng gặp dữ liệu không xử lý được, ví dụ đổi chữ `abc` ra số.
::::

::::deep[Đọc một thông báo lỗi dài, bạn nhìn chỗ nào trước?]
Tên lỗi và câu mô tả ở dòng đầu, rồi dòng đầu tiên có tên file của bạn. Con số sau tên file là số dòng cần mở.
::::

::::deep[Vì sao tách một đoạn code ra thành hàm, khi viết hết trong `main` vẫn chạy?]
Cách tính nằm ở một chỗ nên khi thay đổi chỉ phải sửa một lần. Tên hàm cho người đọc biết đoạn code làm gì, và bạn thử riêng được từng hàm.
::::

## Bài kiểm tra trước khi sang chặng 2

Mở một file trống và viết lại trò đoán số mà không xem bài cũ. Quên tên một lệnh thì cứ tra, người đi làm vẫn tra hằng ngày. Viết xong và chạy đúng thì sang chặng 2. Nếu ngồi trước file trống mà không biết bắt đầu từ đâu, làm lại vài bài tập của chặng này rồi thử lần nữa.
