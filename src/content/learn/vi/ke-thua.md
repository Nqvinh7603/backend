---
title: Kế thừa
goal: Dùng lại code của một class bằng extends, và biết lúc nào không nên dùng.
minutes: 16
---

Công ty trả lương cho Lan ở văn phòng và Minh đi giao hàng. Phiếu lương của hai người giống nhau, chỉ khác là Minh được thêm 15.000 đồng mỗi chuyến. Nếu viết hai class riêng thì phần giống nhau bị chép hai lần, và khi đổi mẫu phiếu bạn dễ sửa class này mà quên class kia.

## Kế thừa class bằng extends và super

**`extends` cho class con dùng lại trường và hàm của class cha, và chỉ viết thêm phần khác.**

`Shipper` (người giao hàng) dựa trên `Employee` (nhân viên):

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

| Code | Nghĩa |
| --- | --- |
| `extends Employee` | Kế thừa (inheritance): `Employee` là class cha, `Shipper` là class con |
| `super(name, baseSalary)` | Gọi constructor của cha để gán các trường của cha |
| `salary()` trong `Shipper` | Ghi đè (override): thay cho hàm cùng tên của cha |
| `super.salary()` | Gọi hàm của cha để lấy lương cơ bản |

Trường `private` của cha vẫn nằm trong object con, nhưng code của con không đọc hay gán trực tiếp được. Muốn cho class con dùng thì khai là `protected`, khi đó code cùng package cũng dùng được.

## Ghi đè hàm với @Override và abstract class

**Hàm nào chạy là do object thật quyết định, dù dòng gọi nằm trong class cha.**

`payslip()` chỉ có ở `Employee`, và nó gọi `salary()`. Bấm từng dòng và nhìn `this`:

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

`new Shipper()` tạo một object duy nhất, chứa cả trường của cha lẫn của con. `this` luôn là object đó, nên Java chọn `salary()` của `Shipper`. Đây là dynamic dispatch bạn đã gặp ở bài Interface.

Nếu gõ sai tên hàm ở class con, `@Override` giúp trình biên dịch phát hiện:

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

Bỏ `@Override` thì đoạn này biên dịch được, `salery()` thành một hàm mới không ai gọi, và lương in ra là 5000000.

Khi đọc code, bạn sẽ gặp thêm hai điều:

- Class không ghi `extends` thì có cha là `Object`, nên object nào cũng có `toString()` và `equals()`.
- `abstract class Employee` là class trừu tượng, không tạo object bằng `new` được. Dòng `abstract int salary();` không có thân hàm, class con phải tự viết.

## Dùng composition khi cách tính lương thay đổi

**Phần nào có thể thay đổi thì để thành một trường có kiểu interface, rồi gán cái khác khi cần.**

Tháng sau Minh chuyển sang làm văn phòng, mà object đã tạo là `Shipper` thì không đổi sang class khác được. Vì vậy hãy để cách tính lương thành một trường của `Employee`:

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

Khi Minh đổi việc, chỉ cần gán `rule` khác, Minh vẫn là object cũ. Giữ object khác trong một trường rồi gọi hàm của nó là composition.

Để chọn, hãy thử câu "class con là một loại class cha":

| Câu đó | Ví dụ | Dùng |
| --- | --- | --- |
| Đúng, và sau này vẫn đúng | Người giao hàng là một loại nhân viên | `extends` |
| Sai, hoặc còn phân vân | Giỏ hàng là một loại món hàng | Composition |

## Tự làm

Hoàn thành cách tính lương cho nhân viên giao hàng, có thưởng từ chuyến thứ 101. Class cha trừu tượng và phiếu lương đã có sẵn.

## Tự kiểm tra

::::deep[Biến kiểu `Employee` đang dẫn tới object `Shipper`. Gọi `salary()` thì bản nào chạy?]
Hàm của `Shipper`. Kiểu của biến quyết định bạn được gọi những hàm nào, còn object thật quyết định hàm của class nào chạy.
::::

::::deep[Vì sao constructor của `Shipper` phải gọi `super(…)`?]
Object `Shipper` chứa cả phần của `Employee`, và constructor của `Employee` gán giá trị cho phần đó. Nó cần tên và lương nên con phải truyền vào.
::::

::::deep[Vì sao không nên cho `Cart` (giỏ hàng) kế thừa một class khác chỉ để mượn vài hàm?]
Giỏ hàng sẽ có cả những hàm không hợp với nó. Muốn dùng lại hàm của class kia thì giữ object của nó trong một trường rồi gọi.
::::

## Khi phỏng vấn hỏi

:::interview[Khi nào dùng kế thừa, khi nào dùng composition?]{level=junior}
**Dùng kế thừa khi con thật sự là một loại của cha và không đổi loại, còn lại nên dùng composition.**

Kế thừa làm class con phụ thuộc chặt vào class cha, nên sửa cha thì con bị ảnh hưởng. Composition giữ phần thay đổi trong một trường kiểu interface, nên thay được cả lúc đang chạy. Ví dụ cách tính lương: nhân viên chuyển bộ phận thì chỉ cần gán cách tính khác.
:::
