---
title: Chuỗi
goal: Cắt, tìm, so sánh và ghép chữ mà không mắc bẫy của dấu ==.
minutes: 16
---

Sổ chi tiêu có nhóm "Ăn uống". Một người gõ `"  Ăn uống "` rồi nhấn Enter, chương trình trả lời không có nhóm này. Họ nhìn màn hình, đọc lại từng chữ, thấy đúng hết. Phần sai là mấy dấu cách ở hai đầu, mà dấu cách thì không ai thấy.

## Dọn hai đầu, rồi cắt lấy đoạn cần

```java run
void main() {
    String note = "  Cà phê sữa ";
    String clean = note.strip();
    IO.println(clean);
    IO.println(clean.length());
    IO.println(clean.charAt(0));
    IO.println(clean.substring(3, 6));
    IO.println(clean.toUpperCase());
    IO.println(clean.contains("sữa"));
}
```

```output
Cà phê sữa
10
C
phê
CÀ PHÊ SỮA
true
```

Chuỗi (`String`) là một dãy ký tự nối tiếp nhau. Mỗi ký tự có chỉ số đếm từ 0 như ô của mảng, và dấu cách cũng là một ký tự. Một ký tự đứng riêng có kiểu `char`, viết trong nháy đơn: `'a'`.

Chuỗi mang theo sẵn nhiều hàm. Muốn gọi thì viết tên biến, dấu chấm, rồi tên hàm. Đoạn trên dùng sáu hàm hay gặp:

| Hàm | Trả ra |
| --- | --- |
| `strip()` | Chuỗi đã bỏ khoảng trắng ở hai đầu |
| `length()` | Số ký tự (đa số emoji tính là 2). Có cặp ngoặc tròn, khác với mảng |
| `charAt(0)` | Ký tự ở chỉ số 0 |
| `substring(3, 6)` | Các ký tự 3, 4, 5, dừng trước 6. `substring(3)` thì lấy tới hết |
| `toUpperCase()` | Chuỗi viết hoa |
| `contains("sữa")` | `true` nếu bên trong có đoạn đó |

Ký tự cuối nằm ở `length() - 1`. Hỏi quá chỗ đó thì chương trình dừng, y như đi quá ô cuối của mảng:

```java fails
void main() {
    String code = "abc";
    IO.println(code.charAt(3));
}
```

```output
java.lang.StringIndexOutOfBoundsException
```

Có người chỉ nhấn Enter mà không gõ gì. Lúc đó bạn nhận chuỗi rỗng `""`, dài 0, và ngay cả `charAt(0)` cũng gây lỗi này. Kiểm tra độ dài trước khi lấy ký tự.

## Một dòng, ba thông tin

Dữ liệu hay được ghi gọn trên một dòng, ngăn nhau bằng dấu phẩy. `split` cắt dòng đó ra thành một mảng chuỗi:

```java run
void main() {
    String line = "Ăn uống,phở bò,45000";
    String[] parts = line.split(",");
    int amount = Integer.parseInt(parts[2]);
    IO.println(parts[1] + " hết " + amount + " đồng");
}
```

```output
phở bò hết 45000 đồng
```

`parts[2]` là chữ `"45000"`, muốn tính toán thì vẫn phải qua `parseInt`. Dấu phẩy dùng thoải mái, nhưng vài dấu như `.` và `|` có nghĩa riêng với `split`, dùng tới thì tra trước.

## Viết hoa rồi mà vẫn chữ thường

```java trace
void main() {
    String name = "lan";
    name.toUpperCase();
    IO.println(name);
    name = name.toUpperCase();
    IO.println(name);
}
```

```output
lan
LAN
```

Dòng 3 gọi `toUpperCase()` hẳn hoi mà in ra vẫn là `lan`. Chuỗi trong Java tạo xong thì không bao giờ đổi, tiếng Anh gọi là immutable. Hàm nào nghe như sửa chuỗi thật ra đều đưa lại một chuỗi mới. Dòng 3 tạo ra `"LAN"` rồi bỏ đó. Dòng 5 cất chuỗi mới vào `name`, nên lần này thấy khác.

Nhờ không đổi được, một chuỗi có thể dùng chung ở nhiều nơi mà không lo nơi này sửa làm nơi kia sai. Bù lại, ghép chuỗi bằng `+` trong một vòng lặp dài sẽ chậm, vì mỗi vòng phải chép lại toàn bộ chữ cũ sang chuỗi mới. Khi đó dùng `StringBuilder`, một bảng nháp cho viết nối thêm vào cuối:

```java run
void main() {
    StringBuilder bar = new StringBuilder();
    for (int i = 1; i <= 5; i++) {
        bar.append("*");
    }
    String result = bar.toString();
    IO.println(result);
}
```

```output
*****
```

`append` viết thêm, `toString()` lấy ra chuỗi hoàn chỉnh. Ghép vài mảnh thì cứ `+` cho dễ đọc.

## Gõ đúng rồi mà máy vẫn bảo sai

Dấu cách đã dọn, giờ tới câu hỏi "có ghi khoản này không". Người dùng gõ đúng chữ `co`:

```java run stdin="co"
void main() {
    String answer = IO.readln();
    IO.println(answer == "co");
    IO.println(answer.equals("co"));
}
```

```output
false
true
```

Chuỗi cũng như mảng, biến chỉ giữ đường dẫn tới nó. `==` hỏi hai đường dẫn có tới cùng một chỗ không. Chuỗi vừa gõ vào và chuỗi viết trong code nằm ở hai chỗ, nên câu trả lời là không. `equals` thì so từng ký tự, và đó mới là điều bạn muốn hỏi. So chuỗi luôn dùng `equals`.

Cái khó chịu là đôi lúc `==` vẫn ra `true`. Hai chuỗi giống nhau viết thẳng trong code được Java gộp làm một, nên bạn tự thử thì đúng, tới lúc người khác gõ vào mới sai.

`equals` coi `"Co"` và `"co"` là khác nhau. Không muốn phân biệt hoa thường thì có `equalsIgnoreCase`.

## Tự làm

Che số điện thoại trước khi in lên phiếu: giữ 3 số đầu và 3 số cuối, phần giữa thay bằng dấu `*`.

## Tự kiểm tra

::::deep[Sau `String s = " a "; s.strip();` thì `s.length()` bằng mấy?]
Vẫn là 3. `strip()` trả ra chuỗi mới dài 1, nhưng không ai cất nó lại. Phải viết `s = s.strip();`.
::::

::::deep[Vì sao `substring(0, 3)` cho đúng 3 ký tự?]
Nó lấy các chỉ số 0, 1, 2 và dừng trước 3. Bỏ số bên phải ra thì độ dài đúng bằng hiệu của hai số: 3 − 0. Nhờ vậy `substring(0, 3)` và `substring(3)` ghép lại vừa khít chuỗi ban đầu.
::::

::::deep[Bạn thử `"co" == "co"` thấy ra `true`. Vậy dùng `==` được không?]
Không. Hai chuỗi đó viết thẳng trong code nên Java dùng chung một object. Chuỗi đọc từ bàn phím, từ file hay cắt ra từ chuỗi khác là object riêng, `==` sẽ ra `false`.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao so sánh chuỗi phải dùng equals mà không dùng ==?]{level=junior}
**`==` hỏi hai biến có dẫn tới cùng một object không, còn `equals` của `String` so nội dung từng ký tự.**

Hai chuỗi cùng nội dung có thể là hai object khác nhau, ví dụ một chuỗi trong code và một chuỗi người dùng gõ. `==` đôi khi ra `true` vì các chuỗi viết thẳng trong code được dùng chung trong một vùng gọi là string pool. Dựa vào điều đó thì code chạy đúng lúc thử và sai lúc có dữ liệu thật.
:::
