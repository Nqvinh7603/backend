---
title: Ôn Java theo ý chính
goal: Trả lời tám câu hỏi Java hay gặp từ bốn ý bạn đã tự tay làm.
minutes: 30
---

Danh sách "100 câu hỏi Java" trông như 100 thứ phải thuộc. Thật ra nhiều câu là một ý được hỏi theo mấy cách. Nắm ý đó thì gặp câu lạ bạn vẫn suy ra được.

## Nói dễ hiểu

Ôn ở đây là **nối lại** những gì đã học, không phải học thêm.

Với mỗi câu bên dưới: đọc câu hỏi, che phần trả lời, nói thành tiếng, rồi mới so. Kẹt ở đâu thì mở bài học ghi ở cuối câu.

## Viết thử

Chương trình này hỏi bốn câu phỏng vấn cùng lúc. Viết ra giấy bốn dòng bạn nghĩ nó sẽ in, rồi hãy xem kết quả.

```java run
import java.util.HashMap;
import java.util.Map;

public class Main {
    record Category(String name) {}

    static void change(Category category) {
        category = new Category("đi lại");
    }

    public static void main(String[] args) {
        Category first = new Category("ăn uống");
        Category second = new Category("ăn uống");
        change(first);
        System.out.println(first.name());
        System.out.println(first == second);
        System.out.println(first.equals(second));

        Map<Category, Integer> totals = new HashMap<>();
        totals.put(first, 45000);
        System.out.println(totals.get(second));
    }
}
```

```output
ăn uống
false
true
45000
```

Dòng 1: hàm chỉ gán lại bản chép của nó. Dòng 2: hai chữ `new` nên có hai object. Dòng 3: `record` tự so theo nội dung. Dòng 4: vì hai khoá bằng nhau nên map tìm ra.

## Bên trong máy

### Ý 1: biến giữ giá trị, hoặc giữ địa chỉ

**Java truyền tham trị hay tham chiếu?** Luôn là tham trị: hàm nhận bản chép của thứ nằm trong biến. Với object, thứ đó là địa chỉ, nên hàm sửa được bên trong object mà không đổi được biến ở nơi gọi. ([Tham chiếu và null](https://steelreed.com/learn/tham-chieu-va-null/))

**`==` khác `equals` thế nào?** Với object, `==` hỏi hai biến có cùng địa chỉ không. `equals` hỏi nội dung có bằng nhau không, theo cách class đó định nghĩa. ([Chuỗi](https://steelreed.com/learn/chuoi/))

**Vì sao `String` không đổi được lại có lợi?** Nhiều biến cùng giữ địa chỉ một chuỗi mà không ai làm hỏng của ai. Nó cũng làm khoá của map được, vì nội dung không đổi thì khoá không bị lạc. ([Chuỗi](https://steelreed.com/learn/chuoi/))

### Ý 2: tìm theo nội dung thì phải định nghĩa "bằng nhau"

**`HashMap` tìm một khoá thế nào?** Nó dùng `hashCode` để chọn ngăn, rồi dùng `equals` để nhận đúng khoá trong ngăn. ([Map và Set](https://steelreed.com/learn/map-va-set/))

**Vì sao viết `equals` thì phải viết `hashCode`?** Hai khoá bằng nhau mà khác `hashCode` thì map thường tìm nhầm ngăn, và không thấy thứ vừa bỏ vào. `record` viết sẵn cả hai, nên hợp làm khoá. ([Record và enum](https://steelreed.com/learn/record-va-enum/))

### Ý 3: nơi gọi chỉ cần biết lời hứa

**Interface khác abstract class ở đâu?** Interface nói object làm được việc gì, và một class nhận được nhiều interface. Abstract class cho các class con dùng chung cả trường lẫn code, nhưng mỗi class chỉ có một cha. ([Interface](https://steelreed.com/learn/interface-va-da-hinh/), [Kế thừa](https://steelreed.com/learn/ke-thua/))

**Khi nào dùng `List`, `Set`, `Map`?** Cần thứ tự và cho phép trùng thì `List`. Cần không trùng thì `Set`. Cần tra theo khoá thì `Map`. ([List](https://steelreed.com/learn/list/))

### Ý 4: chuyện bên ngoài khác với code gọi sai

**Checked và unchecked exception khác nhau thế nào?** Với checked, trình biên dịch bắt bạn xử lý hoặc khai báo `throws`, như `IOException` khi đọc file. Unchecked thường báo code gọi sai, như dùng biến `null`, nên cách chữa là sửa code. ([Exception](https://steelreed.com/learn/exception/))

## Chỗ hay sai

**Trả lời bằng một định nghĩa rồi im.** Thêm một câu "trong dự án của em…" là người nghe biết bạn đã gặp nó.

**Nói quá tay.** "`HashMap` luôn là O(1)" thì sai. Nói "trung bình" thì đúng: nhiều khoá dồn vào một ngăn thì nó chậm đi.

## Tự làm

1. Che phần trả lời, nói cả tám câu, mỗi câu nhiều nhất một phút.
2. Đánh dấu câu nào nói chưa trôi. Mở bài học, đọc lại mục "Bên trong máy".
3. Thêm cho mỗi câu một dòng "trong dự án của em".
4. Làm thêm ở ba chủ đề [Java Core](https://steelreed.com/interview/java-core/), [Collections](https://steelreed.com/interview/collections-dsa/) và [OOP](https://steelreed.com/interview/oop-design/). Với mỗi câu mới, ghi nó thuộc ý mấy.

Bạn đã xong khi hôm sau nói lại cả tám câu mà không cần nhìn.

## Tự kiểm tra

::::deep[Đổi `record Category` ở đầu bài thành class thường, có cùng trường, constructor và hàm `name()`. Dòng nào đổi kết quả?]
Dòng 3 thành `false` và dòng 4 thành `null`. Class đó không có `equals` và `hashCode` riêng, nên máy so theo từng object.
::::

::::deep[Trường `final List<String> tags` có sửa được nội dung không?]
Có. `final` chỉ cấm gán lại biến, tức là giữ nguyên địa chỉ. Object ở địa chỉ đó vẫn `add` được.
::::

::::deep[Vì sao khai `List<Expense> expenses` thay vì `ArrayList<Expense> expenses`?]
Nơi dùng chỉ cần những gì `List` hứa. Sau này đổi class bên trong thì chỉ sửa chỗ có chữ `new`.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn chọn gì làm khoá cho một HashMap, vì sao?]{level=junior}
**Một kiểu không đổi được và so theo nội dung, như `String`, enum hoặc `record` chỉ chứa những kiểu như vậy.**

Map xếp khoá vào ngăn theo `hashCode` lúc bỏ vào. Khoá đổi nội dung sau đó thì map tìm ở ngăn khác và không thấy nữa. Đây là ý 1 và ý 2 nối lại với nhau.
:::
