---
title: "Sổ ôn: Java cơ bản"
goal: Nhắc lại cả chặng trong mười phút và tìm ra chỗ còn hổng.
minutes: 10
kind: sheet
---

Đọc bảng dưới, che cột bên phải lại rồi tự nói ra. Chỗ nào nói không được thì mở đúng bài đó, không cần học lại cả chặng.

## Mỗi thứ một câu

| Thứ | Nhớ là |
| --- | --- |
| [Chương trình](https://steelreed.com/learn/chuong-trinh-dau-tien/) | Trình biên dịch kiểm tra cả file, dịch ra bytecode, JVM chạy bytecode. |
| [Biến](https://steelreed.com/learn/bien-va-kieu-du-lieu/) | Một chỗ có tên trong bộ nhớ. Dấu `=` tính vế phải trước, rồi cất vào vế trái. |
| [Kiểu dữ liệu](https://steelreed.com/learn/bien-va-kieu-du-lieu/) | `int`, `long` cho số nguyên, `double` cho số lẻ gần đúng, `boolean` cho đúng sai, `String` cho chữ. |
| [Đầu vào](https://steelreed.com/learn/nhap-va-tinh/) | Luôn là chữ. Muốn tính thì đổi bằng `Integer.parseInt`. |
| [if](https://steelreed.com/learn/re-nhanh-if/) | Xét từ trên xuống, dừng ở điều kiện đúng đầu tiên. |
| [switch](https://steelreed.com/learn/chon-voi-switch/) | So một giá trị với vài giá trị cố định, cho ra một kết quả. |
| [for](https://steelreed.com/learn/vong-lap-for/) | Lặp khi biết trước số lần. |
| [while](https://steelreed.com/learn/vong-lap-while/) | Lặp chừng nào điều kiện còn đúng. |
| [Hàm](https://steelreed.com/learn/ham/) | Đoạn code có tên: nhận tham số, trả kết quả bằng `return`. |
| [Mảng](https://steelreed.com/learn/mang/) | Dãy ô cùng kiểu, số ô cố định, ô đầu tiên mang số 0. |
| [Chuỗi](https://steelreed.com/learn/chuoi/) | Không sửa được. Hàm nào của nó cũng trả về một chuỗi mới. |

## Nhìn code là nhớ

Chương trình này dùng gần hết những gì bạn vừa học. Đoán kết quả trước khi nhìn xuống.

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

## Dễ nhầm

| Viết | Chuyện xảy ra | Nên viết |
| --- | --- | --- |
| `7 / 2` | Ra `3`, phần lẻ bị bỏ | `7.0 / 2` |
| `"Tổng: " + 2 + 3` | Ra `Tổng: 23` | `"Tổng: " + (2 + 3)` |
| `name == "Lan"` | So hai chuỗi có phải cùng một object không, dễ sai | `name.equals("Lan")` |
| `i <= a.length` | Đi quá ô cuối, ném lỗi lúc chạy | `i < a.length` |
| `text.strip();` | Kết quả bị bỏ đi, `text` vẫn như cũ | `text = text.strip();` |
| `int` cho số trên 2,1 tỷ | Tràn thành số âm, không báo gì | `long` |

## Tự hỏi mình

Nói câu trả lời thành tiếng, rồi mới mở.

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
Quy tắc nằm ở một chỗ nên chỉ phải sửa một lần. Tên hàm nói thay cho lời giải thích, và bạn thử riêng được từng hàm.
::::

## Đi tiếp khi nào

Bạn viết lại được trò đoán số mà không mở bài cũ, trừ khi quên tên một lệnh. Quên tên lệnh là chuyện bình thường, tra lại là được. Không biết bắt đầu từ đâu mới là lúc nên làm lại bài tập của chặng.
