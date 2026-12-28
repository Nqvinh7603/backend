---
title: Kế thừa
goal: Dùng lại code của một class bằng extends, và biết lúc nào không nên dùng.
minutes: 16
---

Công ty trả lương cho Lan ở văn phòng và Minh đi giao hàng. Cả hai có tên, có lương cơ bản, phiếu lương in cùng một mẫu. Khác duy nhất một chỗ là Minh được thêm 15.000 đồng mỗi chuyến.

Viết hai class rời thì phần giống nhau bị chép hai lần. Mai kế toán đổi mẫu phiếu lương, bạn sửa bên Lan và quên bên Minh.

## Minh cũng là một nhân viên

Có thể viết `Shipper` dựa trên `Employee`, nhận lại hết những gì đã có rồi chỉ thêm phần khác:

```java run
class Employee {
    final String name;
    final int baseSalary;

    Employee(String name, int baseSalary) {
        this.name = name;
        this.baseSalary = baseSalary;
    }

    int salary() {
        return baseSalary;
    }

    String payslip() {
        return name + ": " + salary() + " đồng";
    }
}

class Shipper extends Employee {
    final int trips;

    Shipper(String name, int baseSalary, int trips) {
        super(name, baseSalary);
        this.trips = trips;
    }

    @Override
    int salary() {
        return super.salary() + trips * 15000;
    }
}

void main() {
    Employee lan = new Employee("Lan", 8000000);
    Employee minh = new Shipper("Minh", 5000000, 120);
    IO.println(lan.payslip());
    IO.println(minh.payslip());
}
```

```output
Lan: 8000000 đồng
Minh: 6800000 đồng
```

`extends Employee` cho `Shipper` sẵn `name`, `baseSalary` và `payslip()`. Cách này gọi là kế thừa (inheritance), `Employee` là class cha, `Shipper` là class con.

Constructor của con mở đầu bằng `super(name, baseSalary)`, tức là gọi constructor của cha để cha điền phần của cha. Hàm `salary()` trong `Shipper` thay cho bản cùng tên của cha, và bên trong nó `super.salary()` gọi lại bản cũ để lấy lương cơ bản, rồi cộng tiền chuyến.

Nếu cha có trường `private` thì trường đó vẫn nằm trong object con, chỉ là code của con không đụng thẳng vào được. Muốn mở cho class con thì có mức `protected`, dùng được ở class con và ở code cùng package.

## Phiếu lương gọi salary nào

Hàm `payslip()` chỉ được viết ở `Employee`, và nó gọi `salary()`. Với Minh thì bản nào chạy? Bấm từng dòng và nhìn `this`:

```java trace
class Employee {
    int baseSalary = 5000000;

    int salary() {
        return baseSalary;
    }

    String payslip() {
        return "Lương: " + salary();
    }
}

class Shipper extends Employee {
    int trips = 120;

    @Override
    int salary() {
        return super.salary() + trips * 15000;
    }
}

void main() {
    Employee minh = new Shipper();
    IO.println(minh.payslip());
}
```

```output
Lương: 6800000
```

`new Shipper()` tạo ra một object duy nhất, chứa cả trường của cha lẫn của con. Khi đi vào `payslip()`, `this` vẫn là object `Shipper` đó, nên máy chọn `salary()` của `Shipper`. Dòng gọi nằm trong class cha hay biến có kiểu `Employee` cũng không đổi được điều này. Đây là dynamic dispatch bạn đã gặp ở bài Interface.

Vì bản của con được chọn âm thầm như vậy, gõ sai tên hàm là một lỗi khó tìm. May là có `@Override`:

```java fails
class Employee {
    int salary() {
        return 5000000;
    }
}

class Shipper extends Employee {
    @Override
    int salery() {
        return 6800000;
    }
}

void main() {
    IO.println(new Shipper().salary());
}
```

```output
error: method does not override or implement a method from a supertype
```

Bỏ dòng `@Override` đi thì đoạn này biên dịch được, `salery()` thành một hàm mới chẳng ai gọi, và lương in ra 5000000.

Có hai điều nữa bạn sẽ gặp khi đọc code. Class không ghi `extends` thì có cha là `Object`, class gốc của Java, nên object nào cũng có `toString()` và `equals()`. Và nếu công ty không có ai chỉ là "nhân viên chung chung", người ta viết `abstract class Employee` với một dòng `abstract int salary();` không thân hàm. Class trừu tượng (abstract class) như thế không `new` được, class con phải tự viết `salary()`, còn `payslip()` thì vẫn dùng chung.

## Tháng sau Minh vào văn phòng

Minh nghỉ chạy xe, chuyển sang làm văn phòng. Rắc rối ở chỗ object đã tạo là `Shipper` thì mãi mãi là `Shipper`. Cách tính lương lại là thứ thay đổi được, nên hợp hơn là để nó làm một trường, có kiểu là interface:

```java run
interface PayRule {
    int salary(int base);
}

record FixedPay() implements PayRule {
    @Override
    public int salary(int base) {
        return base;
    }
}

record TripPay(int trips) implements PayRule {
    @Override
    public int salary(int base) {
        return base + trips * 15000;
    }
}

class Employee {
    int baseSalary = 5000000;
    PayRule rule = new TripPay(120);
}

void main() {
    Employee minh = new Employee();
    IO.println(minh.rule.salary(minh.baseSalary));
    minh.rule = new FixedPay();
    IO.println(minh.rule.salary(minh.baseSalary));
}
```

```output
6800000
5000000
```

Tháng sau chỉ cần gán `rule` khác, Minh vẫn là object cũ. (`FixedPay()` để ngoặc trống vì nó không cần mang dữ liệu nào.) Ghép object bằng cách giữ object khác trong một trường gọi là composition.

Để chọn giữa hai cách, thử đọc thành câu "con là một cha". Người giao hàng là một nhân viên, nghe được. Giỏ hàng là một món hàng, nghe sai rồi. Câu đó đúng, và sẽ còn đúng mãi, thì hãy dùng `extends`. Còn phân vân thì chọn interface cộng một trường. Code Spring Boot ở chặng Web cũng chủ yếu viết theo lối này.

## Tự làm

Hoàn thành cách tính lương cho nhân viên giao hàng, có thưởng từ chuyến thứ 101. Class cha trừu tượng và phiếu lương đã có sẵn.

## Tự kiểm tra

::::deep[Biến kiểu `Employee` đang dẫn tới object `Shipper`. Gọi `salary()` thì bản nào chạy?]
Bản của `Shipper`. Kiểu của biến quyết định được gọi hàm nào, còn object thật quyết định bản nào chạy.
::::

::::deep[Vì sao constructor của `Shipper` phải gọi `super(…)`?]
Object `Shipper` chứa cả phần của `Employee`, và phần đó do constructor của `Employee` điền. Class cha đòi tên và lương thì con phải đưa.
::::

::::deep[Vì sao không nên cho `Cart` (giỏ hàng) kế thừa một class khác chỉ để mượn vài hàm?]
Giỏ hàng sẽ nhận cả những hàm không hợp với nó. Cần mượn việc thì giữ object kia trong một trường rồi gọi.
::::

## Khi phỏng vấn hỏi

:::interview[Khi nào dùng kế thừa, khi nào dùng composition?]{level=junior}
**Dùng kế thừa khi con thật sự là một loại của cha và không đổi loại, còn lại nên dùng composition.**

Kế thừa buộc chặt con vào cha, sửa cha là con chịu ảnh hưởng. Composition giữ phần thay đổi trong một trường kiểu interface, nên thay được cả lúc đang chạy. Ví dụ cách tính lương: nhân viên chuyển bộ phận thì chỉ cần gán cách tính khác.
:::
