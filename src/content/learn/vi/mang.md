---
title: Mảng
goal: Giữ nhiều giá trị cùng kiểu dưới một cái tên và duyệt qua chúng bằng vòng lặp.
minutes: 14
---

Bạn ghi tiền chi của 7 ngày vào `day1`, `day2`… tới `day7`. Muốn tính tổng thì phải viết đủ bảy cái tên. Sang tháng có 30 ngày là 30 biến, và vòng lặp không giúp được gì, vì nó không tự ghép ra tên `day` kèm con số được.

## Nói dễ hiểu

**Mảng** (array) là một dãy ô cùng kiểu, mang chung một cái tên. Mỗi ô có một số thứ tự gọi là **chỉ số** (index), đếm từ 0.

Hình dung một dãy tủ gửi đồ. Cả dãy có một tên, từng tủ có số. Muốn lấy đồ, bạn nói tên dãy và số tủ. Mảng cũng vậy, chỉ khác là tủ đầu tiên mang số 0.

## Viết thử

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
| `int[] spending` | Biến giữ một mảng số nguyên |
| `{45_000, 30_000, 120_000}` | Tạo mảng có sẵn ba giá trị |
| `spending[0]` | Ô đầu tiên. Đọc hay gán đều được, như một biến thường |
| `spending.length` | Số ô của mảng, không có cặp ngoặc tròn |

Chưa biết giá trị thì tạo mảng bằng `new int[7]`. Bạn được bảy ô, ô nào cũng là 0. Số ô chốt ngay lúc tạo, sau đó không thêm hay bớt được.

Khi chỉ cần từng giá trị mà không cần chỉ số, có cách viết gọn hơn là **for-each**. Đọc là "với mỗi `amount` trong `spending`":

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

## Bên trong máy

Các ô của mảng nằm **sát nhau** trong bộ nhớ, ô nào cũng rộng bằng nhau. Một ô `int` rộng 4 byte (1 byte là 8 bit). Máy nhớ chỗ mảng bắt đầu, rồi tính ra chỗ của từng ô:

```text
chỗ của ô i = chỗ bắt đầu + i × 4
```

Vậy chỉ số là **khoảng cách tới ô đầu tiên**. Ô đầu tiên cách chính nó 0 ô, nên nó mang số 0. Nhờ phép tính này, lấy ô thứ một triệu cũng tốn đúng một lần tính như lấy ô đầu. Các ô phải sát nhau, nên mảng cũng không nới thêm được: chỗ ngay sau nó có thể đang chứa thứ khác.

Bấm từng dòng để xem `i` đi qua các ô:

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

Biến `cups` hiện `#1` chứ không hiện các con số. Mảng là một object nằm ở vùng nhớ khác tên là heap, còn biến chỉ giữ đường dẫn tới nó. Bài [Tham chiếu và null](https://steelreed.com/learn/tham-chieu-va-null/) sẽ nói kỹ.

## Chỗ hay sai

**Đi quá ô cuối.** Mảng có 3 ô thì ô cuối mang số 2:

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

Thông báo nói đủ hai con số: bạn hỏi ô số 3, mà mảng chỉ dài 3. Code vẫn biên dịch được, tới lúc chạy mới hỏng, vì phải chạy thì mới biết `i` bằng mấy. Sửa `<=` thành `<`.

**Gán vào biến của for-each rồi tưởng mảng đã đổi.**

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

Mỗi vòng, giá trị trong ô được chép sang biến `cup`. Bạn sửa bản chép, ô vẫn như cũ. Muốn sửa mảng thì dùng `for` có chỉ số và gán `cups[i] = 0`.

## Tự làm

Cho điểm của cả nhóm chơi. Tìm điểm cao nhất và người đạt điểm đó đứng thứ mấy.

## Tự kiểm tra

::::deep[Mảng `int[] a = new int[5]` có những chỉ số nào, `a[4]` đang bằng mấy?]
Từ 0 đến 4. `a[4]` là ô cuối và bằng 0, vì mảng số vừa tạo xong thì ô nào cũng là 0.
::::

::::deep[Vì sao nên viết `i < cups.length` mà không viết `i < 3`?]
Mai mảng có 5 ô thì `cups.length` tự thành 5, còn số 3 thì bạn phải nhớ đi sửa. Quên sửa là hai ô cuối bị bỏ qua mà không có thông báo lỗi nào.
::::

::::deep[Bạn cần thêm ngày thứ 8 vào mảng 7 ô. Làm được không?]
Không thêm thẳng được, vì số ô đã chốt lúc tạo. Phải tạo mảng mới 8 ô rồi chép từng giá trị sang. Chặng sau bạn sẽ gặp `List`, thứ tự làm việc đó giúp bạn.
::::

## Khi phỏng vấn hỏi

:::interview[Lấy phần tử ở vị trí bất kỳ trong mảng nhanh hay chậm, vì sao?]{level=junior}
**Nhanh, và số bước không phụ thuộc mảng dài hay ngắn.**

Các ô nằm sát nhau và rộng bằng nhau, nên máy tính ra ngay chỗ của ô `i` bằng một phép nhân và một phép cộng. Tìm một **giá trị** khi chưa biết nó ở ô nào thì khác: phải xem lần lượt từng ô, mảng càng dài càng lâu.
:::
