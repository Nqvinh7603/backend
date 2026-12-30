---
title: Mảng
goal: Giữ nhiều giá trị cùng kiểu dưới một cái tên và duyệt qua chúng bằng vòng lặp.
minutes: 14
---

Bảy biến `day1`, `day2`… `day7` giữ tiền chi của một tuần. Muốn cộng lại, bạn phải gõ đủ bảy cái tên, ghi cả tháng thì cần ba mươi biến. Vòng lặp cũng không giúp được, vì Java không cho ghép chữ `day` với một con số để thành tên biến.

## Khai báo mảng và truy cập từng ô bằng chỉ số

**Mảng giữ nhiều giá trị cùng kiểu dưới một tên. Ô đầu tiên mang số 0, nên mảng 3 ô có ô cuối là số 2.**

```java run
void main() {
    int[] spending = {45_000, 30_000, 120_000};
    IO.println("Ngày đầu: " + spending[0]);

    spending[1] = 35_000;
    IO.println("Số ngày: " + spending.length);

    int total = 0;
    for (int i = 0; i < spending.length; i++) {
        total = total + spending[i];
    }
    IO.println("Tổng: " + total);
}
```

```output
Ngày đầu: 45000
Số ngày: 3
Tổng: 200000
```

| Viết | Nghĩa |
| --- | --- |
| `int[] spending = {…}` | Tạo một mảng (array) số nguyên với sẵn các giá trị trong ngoặc nhọn |
| `spending[0]` | Ô đầu tiên. Số trong ngoặc vuông gọi là chỉ số (index) |
| `spending[1] = 35_000` | Sửa ô thứ hai |
| `spending.length` | Số ô của mảng |

Trong vòng lặp, `i` chạy 0, 1, 2 nên `spending[i]` lần lượt là tiền của từng ngày. Mảng có 7 ngày hay 30 ngày thì vòng lặp vẫn giữ nguyên.

Viết `<=` trong điều kiện thì vòng lặp hỏi tới ô số 3, là ô không có:

```java fails
void main() {
    int[] cups = {6, 7, 8};
    for (int i = 0; i <= cups.length; i++) {
        IO.println(cups[i]);
    }
}
```

```output
java.lang.ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3
```

Ba ô đầu vẫn in ra rồi chương trình mới dừng. Trình biên dịch không báo trước, vì nó không kiểm tra `i` sẽ bằng mấy khi chạy.

## Cách mảng nằm trong bộ nhớ và chỉ số bắt đầu từ 0

**Các ô nằm sát nhau và rộng bằng nhau, nên máy tính ra ngay vị trí của ô bất kỳ bằng một phép tính.**

Một ô `int` rộng 4 byte, mỗi byte là 8 bit:

```text
chỗ của ô i = chỗ bắt đầu + i × 4
```

Chỉ số cho biết một ô cách ô đầu bao nhiêu ô, nên ô đầu mang số 0. Đổi lại, số ô cố định từ lúc tạo mảng. Vùng nhớ ngay sau mảng có thể đang chứa dữ liệu khác nên mảng không dài thêm được.

Khi chưa biết giá trị, bạn chỉ cần nói số ô. Đoạn này ghi số cốc nước đã uống mỗi ngày:

```java trace
void main() {
    int[] cups = new int[3];
    cups[0] = 6;
    cups[2] = 8;
    int total = 0;
    for (int i = 0; i < cups.length; i++) {
        total = total + cups[i];
    }
    IO.println(total + " cốc nước");
}
```

```output
14 cốc nước
```

Vừa tạo xong thì cả ba ô đều là 0. Ngày thứ hai không ai ghi nên vẫn là 0.

Khung chạy từng dòng hiện `cups` là `#1`, vì mảng nằm ở vùng nhớ khác tên là heap, biến `cups` chỉ giữ thông tin mảng nằm ở đâu. Bài [Tham chiếu và null](https://steelreed.com/learn/tham-chieu-va-null/) sẽ nói kỹ.

## Duyệt mảng bằng vòng lặp for-each

**Chỉ cần đọc giá trị thì dùng for-each. Cần chỉ số hoặc muốn sửa ô thì dùng `for` thường.**

```java run
void main() {
    int[] spending = {45_000, 35_000, 120_000};
    int bigDays = 0;
    for (int amount : spending) {
        if (amount > 100_000) {
            bigDays++;
        }
    }
    IO.println("Số ngày chi trên 100 nghìn: " + bigDays);
}
```

```output
Số ngày chi trên 100 nghìn: 1
```

Đọc là "với mỗi `amount` trong `spending`". Không có `i` nên bạn không thể viết nhầm chỉ số vượt quá ô cuối.

For-each không sửa được các số trong mảng:

```java run
void main() {
    int[] cups = {6, 7, 8};
    for (int cup : cups) {
        cup = 0;
    }
    IO.println(cups[0]);
}
```

```output
6
```

Mỗi vòng, giá trị trong ô được chép sang biến `cup`, nên `cup = 0` chỉ sửa bản chép. Muốn sửa thật, dùng `for` có chỉ số và viết `cups[i] = 0`.

## Tự làm

Cho điểm của cả nhóm chơi. Tìm điểm cao nhất và người đạt điểm đó đứng thứ mấy.

## Tự kiểm tra

::::deep[Mảng `int[] a = new int[5]` có những chỉ số nào, `a[4]` đang bằng mấy?]
Từ 0 đến 4. `a[4]` là ô cuối và bằng 0, vì mảng số vừa tạo xong thì ô nào cũng là 0.
::::

::::deep[Vì sao nên viết `i < cups.length` mà không viết `i < 3`?]
Nếu sau này mảng có 5 ô, `cups.length` tự thành 5, còn số 3 thì bạn phải nhớ sửa lại. Quên sửa thì hai ô cuối bị bỏ qua mà không có thông báo lỗi nào.
::::

::::deep[Bạn cần thêm ngày thứ 8 vào mảng 7 ô. Làm được không?]
Không thêm thẳng được, vì số ô đã cố định lúc tạo mảng. Phải tạo mảng mới 8 ô rồi chép từng giá trị sang. Chặng sau bạn sẽ gặp `List`, kiểu dữ liệu tự làm việc đó cho bạn.
::::

## Khi phỏng vấn hỏi

:::interview[Lấy phần tử ở vị trí bất kỳ trong mảng nhanh hay chậm, vì sao?]{level=junior}
**Nhanh, và số bước không phụ thuộc mảng dài hay ngắn.**

Các ô nằm sát nhau và rộng bằng nhau, nên máy tính ra ngay chỗ của ô `i` bằng một phép nhân và một phép cộng. Tìm một **giá trị** khi chưa biết nó ở ô nào thì khác: phải xem lần lượt từng ô, mảng càng dài càng lâu.
:::
