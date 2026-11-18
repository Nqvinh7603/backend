---
title: "Lập trình hướng đối tượng: class, object, constructor, static và access modifier"
description: "Class và object, constructor và this, static, package và import, access modifier, kèm bài tập class Student và Lab 04 về đóng gói và quyền truy cập giữa các package."
date: 2026-11-17
area: oop-design
level: junior
kind: concept
series: backend-fundamentals
tags: [class-object, constructor, static, package, access-modifier]
---

> Cụm bài **Lập trình hướng đối tượng**: **1. Class, object, access modifier** · [2. Bất biến, equals/hashCode, final](/posts/bat-bien-equals-hashcode-va-final) · [3. Kế thừa, đóng gói, đa hình](/posts/ke-thua-dong-goi-va-da-hinh) · [4. Abstract class, interface](/posts/abstract-class-va-interface) · [5. UML, quan hệ giữa class](/posts/lap-trinh-huong-doi-tuong-phan-2) · [6. Wrapper, BigDecimal, String](/posts/wrapper-bigdecimal-va-string)

Khi chương trình chỉ có vài trăm dòng, viết toàn hàm `static` vẫn chạy ổn. Nhưng một backend thật có hàng trăm khái niệm nghiệp vụ: đơn hàng, khách hàng, thanh toán, kho... Nếu dữ liệu và logic nằm rải rác khắp nơi, sửa một chỗ sẽ hỏng ba chỗ khác. **Lập trình hướng đối tượng (OOP)** gom dữ liệu và hành vi liên quan vào một chỗ (object), đặt ranh giới rõ ràng giữa các phần, nhờ vậy hệ thống lớn vẫn dễ tái sử dụng, mở rộng và bảo trì.

Đây là phần nền của cụm bài: class và object, constructor, `static`, package và access modifier. Chỉ cần biết cú pháp ở [Java cơ bản](/posts/java-co-ban) là đọc được. Object bất biến, `equals`/`hashCode` và `final` ở [phần 2](/posts/bat-bien-equals-hashcode-va-final); bốn tính chất OOP ở [phần 3](/posts/ke-thua-dong-goi-va-da-hinh) (kế thừa, đóng gói, đa hình) và [phần 4](/posts/abstract-class-va-interface) (trừu tượng, thứ tự khởi tạo); UML và quan hệ giữa các class ở [phần 5](/posts/lap-trinh-huong-doi-tuong-phan-2); wrapper, `BigDecimal` và `String` ở [phần 6](/posts/wrapper-bigdecimal-va-string).

## 1. Object và class

**Object** đại diện cho một thực thể có thể xác định rõ ràng, có:

- **Trạng thái (state)**, thể hiện qua thuộc tính (field). Ví dụ một con vật có tên, tuổi, giới tính, cân nặng.
- **Hành vi (behavior)**, thể hiện qua method. Ví dụ con vật biết di chuyển, ăn, kêu, ngủ.
- **Định danh (identity)**: hai con chó cùng tên, cùng tuổi vẫn là hai object khác nhau. Slide không nhắc tới ý này, nhưng nó chính là lý do có sự khác biệt giữa `==` và `equals`.

**Class** là khuôn mẫu, còn object là sản phẩm cụ thể được đúc ra từ khuôn đó. Một khuôn bánh có thể đúc ra hàng triệu cái bánh. Mỗi object được tạo ra từ class gọi là một **instance** của class đó.

```java
class Animal {
    String name;          // field: trạng thái
    int age;

    void eat() {          // method: hành vi
        System.out.println(name + " đang ăn");
    }
}
```

Slide viết "mọi thứ trong Java đều nằm trong class". Chính xác hơn là mọi code đều nằm trong một **kiểu** (type): class, interface, enum, record. Từ Java 25, compact source file cho phép viết `void main()` mà không cần khai báo class, nhưng compiler vẫn ngầm tạo ra một class.

### Constructor

Constructor là một "hàm" đặc biệt chỉ dùng để khởi tạo object:

- Tên trùng với tên class.
- Không có kiểu trả về, kể cả `void`. Nếu viết `void Animal()` thì đó là một method bình thường, không phải constructor, một bug khá khó phát hiện.
- Chỉ được gọi qua `new` (hoặc `this(...)`/`super(...)` từ constructor khác).

```java
class Animal {
    private final String name;
    private int age;

    Animal(String name) {             // overload constructor
        this(name, 0);                // gọi constructor khác: constructor chaining
    }

    Animal(String name, int age) {
        if (age < 0) throw new IllegalArgumentException("age must be >= 0");
        this.name = name;             // this.name là field, name là tham số
        this.age = age;
    }

    void showInfo() {
        System.out.printf("Tên: %s - Tuổi: %d%n", name, age);
    }
}

Animal dog = new Animal("Mực", 2);    // khai báo + tạo
Animal cat;                           // chỉ khai báo, cat chưa trỏ vào đâu
cat = new Animal("Mướp");             // tạo sau
dog.showInfo();                       // truy cập qua dấu chấm
```

- `this` dùng để phân biệt field với tham số trùng tên.
- Một class có thể có nhiều constructor với danh sách tham số khác nhau.
- Nếu bạn **không viết constructor nào**, compiler tự thêm một *default constructor* không tham số. Chỉ cần viết một constructor bất kỳ là constructor mặc định đó biến mất. Đây là lỗi hay gặp khi framework (JPA, Jackson) cần constructor không tham số.
- Constructor nên đảm bảo object **hợp lệ ngay từ khi sinh ra** (kiểm tra invariant). Đừng để object tồn tại ở trạng thái nửa vời rồi trông chờ ai đó gọi setter cho đủ.

`new` thực hiện những việc sau: cấp phát vùng nhớ trên heap, gán giá trị mặc định cho các field, chạy các khối khởi tạo và lời gọi `super(...)`, chạy thân constructor, rồi trả về tham chiếu.

## 2. `static`: thuộc về class, không thuộc về object

```mermaid
flowchart TB
  C["class Animal<br/>static int count = 3"]
  A1["dog1<br/>name=Mực"]
  A2["dog2<br/>name=Vàng"]
  A3["dog3<br/>name=Đốm"]
  A1 -. chung .-> C
  A2 -. chung .-> C
  A3 -. chung .-> C
```

- **Biến static** chỉ có một bản duy nhất, dùng chung cho mọi instance. Truy cập qua `ClassName.variable`.
- **Method static** không gắn với object nào, nên **không có `this`** và không truy cập được field của instance. Gọi qua `ClassName.method()`.
- Biến và method static cũng có access modifier như các thành viên khác.

Ví dụ trong slide tăng `Animal.count++` ở bên ngoài sau mỗi lần `new`. Làm vậy dễ quên và lộ chi tiết nội bộ. Nên để class tự đếm trong constructor:

```java
class Animal {
    private static int count = 0;
    private final String name;

    Animal(String name) {
        this.name = name;
        count++;                      // chưa thread-safe; xem phần senior bên dưới
    }

    static int count() { return count; }
}
```

:::tradeoff[Thành viên static hay thành viên instance]{level=junior}
**Khi nào dùng static?** Câu hỏi cần đặt ra là: *giá trị hoặc hành vi này có phụ thuộc vào trạng thái của từng object không?*

- `name`, `age` khác nhau theo từng con vật, nên là field của instance.
- Hàm tiện ích không cần trạng thái (`Math.max`, `List.of`, `Integer.parseInt`), hằng số (`static final`), factory method (`Order.create(...)`) thì nên là static.

:::

Slide lấy ví dụ `static double chuVi(Circle c)` nhận vào một hình tròn. Cách đó chạy được, nhưng hướng đối tượng hơn là để chính hình tròn tính chu vi của nó: `circle.perimeter()`. Đây đúng là ý của tính đóng gói ở [phần 3](/posts/ke-thua-dong-goi-va-da-hinh). Và nên dùng `Math.PI` thay cho `3.14`.

:::pitfall[Trạng thái static có thể thay đổi thực chất là biến toàn cục]{level=mid}
**Góc nhìn production:** trạng thái static có thể thay đổi (`static Map cache`) thực chất là biến toàn cục. Nó khó test (không mock được, dữ liệu rò từ test này sang test khác), không thread-safe, và gây rò rỉ bộ nhớ nếu cứ lớn dần. Trong Spring, ta để container quản lý singleton bean thay vì dùng static.

:::

## 3. Package và import

Package là thư mục dùng để nhóm các class liên quan, đồng thời tạo **namespace** để hai class cùng tên ở hai package khác nhau không đụng nhau (`java.util.Date` và `java.sql.Date`).

```java
// File: src/main/java/com/vinhnq/shape/Circle.java
package com.vinhnq.shape;

public class Circle { ... }
```

```java
// File ở package khác
package com.vinhnq.app;

import com.vinhnq.shape.Circle;       // import một class
import java.util.*;                   // import cả package (không gồm package con)

public class App {
    Circle c = new Circle(2);
}
```

- Class cùng package dùng lẫn nhau không cần import. `java.lang` (`String`, `Math`...) luôn được import sẵn.
- Quy ước đặt tên: chữ thường, tên miền đảo ngược (`com.company.project.module`). Slide dùng tên `Shape` viết hoa, không đúng quy ước.
- Lệnh `package` phải là lệnh đầu tiên của file (chỉ comment được đứng trước), mỗi file thuộc đúng một package, và thư mục phải khớp tên package: `com.vinhnq.shape.Circle` nằm ở `.../com/vinhnq/shape/Circle.java`. Compiler và IDE dựa vào quy ước này để tìm class.
- `import static` nhập thành viên static để gọi không cần tên class: `import static java.lang.Math.PI;` rồi viết `PI * r * r`. Hợp với hằng và assertion trong test (`assertThat(...)`); lạm dụng thì người đọc không còn biết method đến từ đâu.

:::tradeoff[Chia package theo tính năng hay theo tầng]{level=mid}
- Ở dự án lớn, cách chia package thể hiện kiến trúc. Chia theo tính năng (`order`, `payment`) thường dễ bảo trì hơn chia theo tầng (`controller`, `service`, `repository`), vì nhờ đó có thể để nhiều class ở mức package-private.

:::

## 4. Access modifier

| Modifier | Trong class | Cùng package | Subclass ở package khác | Mọi nơi |
| --- | --- | --- | --- | --- |
| `private` | ✓ | | | |
| *(default, package-private)* | ✓ | ✓ | | |
| `protected` | ✓ | ✓ | ✓ | |
| `public` | ✓ | ✓ | ✓ | ✓ |

- Áp dụng cho field, method, constructor. Class top-level chỉ được là `public` hoặc default. Nested class thì dùng được cả bốn.
- Với method, `private` nghĩa là chỉ gọi được từ bên trong class khai báo method đó. (Slide về method ghi "class định nghĩa *thuộc tính*", đó là lỗi chép lại từ slide về thuộc tính.)

:::pitfall[`protected` còn mở quyền truy cập cho cả package]{level=junior}
- `protected` còn cho truy cập từ cùng package, không chỉ từ lớp con. Nhiều người không để ý điều này.

:::

- Nguyên tắc: **bắt đầu từ mức hẹp nhất** (`private`) và chỉ mở rộng khi thật sự cần. Thứ gì đã `public` là đã thành hợp đồng với bên ngoài, muốn đổi thì phải lo tương thích ngược.
- Từ Java 9, module system (`module-info.java`) thêm một tầng nữa: package `public` mà không được `exports` thì module khác cũng không dùng được.

## Bài tập

Đề đã viết lại ngắn gọn. Code đã chạy thử trên JDK 21.

### 1. Class `Circle`: bán kính, chu vi, diện tích

```java
public final class Circle {
    private final double radius;

    public Circle(double radius) {
        if (radius < 0) throw new IllegalArgumentException("radius must be >= 0");
        this.radius = radius;
    }

    public double perimeter() { return 2 * Math.PI * radius; }
    public double area() { return Math.PI * radius * radius; }

    public static void main(String[] args) {
        Circle c = new Circle(5.5);
        System.out.printf("Chu vi: %.2f, diện tích: %.2f%n", c.perimeter(), c.area()); // 34.56, 95.03
    }
}
```

Hành vi nằm trong object (đóng gói), object bất biến, dữ liệu được kiểm tra ngay trong constructor.

### 2. Class `Student`

Yêu cầu: sinh viên có họ tên, địa chỉ, email, số điện thoại, mã sinh viên (gồm chữ và số); có các hành động đi học, làm bài tập, nộp học phí, làm bài kiểm tra, in thông tin; có constructor có và không có tham số, getter và setter; tạo vài sinh viên rồi gọi các hành động.

```java
public class Student {
    private static final Pattern CODE = Pattern.compile("[A-Z]\\d{2}[A-Z]{4}\\d{3}");   // ví dụ B22DCCN175
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private String code;
    private String fullName;
    private String address;
    private String email;
    private String phone;
    private boolean tuitionPaid;

    public Student() { }    // đề yêu cầu có; framework như Jackson/JPA cũng cần constructor này

    public Student(String code, String fullName, String address, String email, String phone) {
        setCode(code);
        setFullName(fullName);
        this.address = address;
        setEmail(email);
        this.phone = phone;
    }

    public void attendClass(String subject) { System.out.println(fullName + " đi học môn " + subject); }
    public void doHomework(String title)    { System.out.println(fullName + " làm bài: " + title); }
    public void takeExam(String subject)    { System.out.println(fullName + " kiểm tra môn " + subject); }

    public void payTuition(BigDecimal amount) {
        if (amount.signum() <= 0) throw new IllegalArgumentException("Số tiền phải > 0");
        tuitionPaid = true;
        System.out.println(fullName + " đã nộp " + amount);
    }

    public String getCode() { return code; }
    public void setCode(String code) {
        if (code == null || !CODE.matcher(code).matches())
            throw new IllegalArgumentException("Mã sinh viên không hợp lệ: " + code);
        this.code = code;
    }
    public String getFullName() { return fullName; }
    public void setFullName(String fullName) {
        if (fullName == null || fullName.isBlank()) throw new IllegalArgumentException("Thiếu họ tên");
        this.fullName = fullName.strip();
    }
    public String getEmail() { return email; }
    public void setEmail(String email) {
        if (email == null || !EMAIL.matcher(email).matches())
            throw new IllegalArgumentException("Email không hợp lệ: " + email);
        this.email = email;
    }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public boolean isTuitionPaid() { return tuitionPaid; }   // không có setter: chỉ đổi qua payTuition

    @Override public String toString() {
        return "Student[%s, %s, %s, %s, %s, đã nộp học phí=%b]"
                .formatted(code, fullName, address, email, phone, tuitionPaid);
    }

    public static void main(String[] args) {
        Student s = new Student("B22DCCN175", "Nguyễn Văn A", "Hà Nội", "a@example.com", "0900000000");
        s.attendClass("Java");
        s.doHomework("OOP");
        s.payTuition(new BigDecimal("15000000"));
        s.takeExam("Java");
        System.out.println(s);
    }
}
```

Đề bắt có setter cho mọi field. Tuy vậy, mình vẫn đặt phần kiểm tra dữ liệu bên trong setter, và không cho đặt trực tiếp `tuitionPaid` từ bên ngoài, vì trạng thái đó chỉ được đổi qua hành vi `payTuition`. Đó là đóng gói thật sự, không chỉ là getter/setter.

### 3. Lab 04: class `Employee` đóng gói trong package `model`

**Đề (diễn giải):** tạo package `lab04` với hai package con: `model` chứa class `Employee`, package còn lại chứa `main`. `Employee` có các field `private`: tên, tuổi, phòng ban, lương, công ty; một constructor nhận 4 tham số (không có công ty), getter/setter, một method in thông tin và một method tăng lương 15% khi đầu vào hợp lệ. Trong `main`, tạo hai nhân viên, in thông tin, tăng lương rồi in lại. Đi kèm là bài thử access modifier: từ một package khác, truy cập lần lượt field `private`, default, `protected`, `public` để xem dòng nào biên dịch được.

**Lời giải:** hai file, biên dịch bằng `javac -d out $(find src -name '*.java')` rồi chạy `java -cp out lab04.app.Main`.

```java
// src/lab04/model/Employee.java
package lab04.model;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

public final class Employee {
    public static final String DEFAULT_COMPANY = "ABC Corporation";
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    private String name;
    private int age;
    private String department;
    private BigDecimal salary;
    private String company;

    public Employee(String name, int age, String department, BigDecimal salary) {
        this(name, age, department, salary, DEFAULT_COMPANY);
    }

    public Employee(String name, int age, String department, BigDecimal salary, String company) {
        setName(name);
        setAge(age);
        setDepartment(department);
        if (salary == null || salary.signum() < 0) throw new IllegalArgumentException("salary must be >= 0");
        this.salary = salary;
        setCompany(company);
    }

    /** Tăng lương theo phần trăm, ví dụ raiseSalary(15) là +15%. */
    public void raiseSalary(double percent) {
        if (percent <= 0) throw new IllegalArgumentException("percent must be > 0, got " + percent);
        BigDecimal factor = BigDecimal.ONE.add(BigDecimal.valueOf(percent).divide(HUNDRED));
        salary = salary.multiply(factor).setScale(2, RoundingMode.HALF_UP);
    }

    public void showInfo() {
        System.out.printf("Name: %s%nAge: %d%nDepartment: %s%nSalary: %s%nCompany: %s%n-------------------------%n",
                name, age, department, salary.toPlainString(), company);
    }

    public String getName() { return name; }
    public void setName(String name) {
        if (name == null || name.isBlank()) throw new IllegalArgumentException("name is required");
        this.name = name.strip();
    }
    public int getAge() { return age; }
    public void setAge(int age) {
        if (age < 18 || age > 70) throw new IllegalArgumentException("age out of range: " + age);
        this.age = age;
    }
    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = Objects.requireNonNull(department, "department"); }
    public BigDecimal getSalary() { return salary; }   // không có setSalary: lương chỉ đổi qua raiseSalary
    public String getCompany() { return company; }
    public void setCompany(String company) { this.company = Objects.requireNonNull(company, "company"); }
}
```

```java
// src/lab04/app/Main.java
package lab04.app;

import java.math.BigDecimal;
import java.util.List;
import lab04.model.Employee;

public class Main {
    public static void main(String[] args) {
        List<Employee> staff = List.of(
                new Employee("Lan", 25, "Sales", new BigDecimal("8000")),
                new Employee("Minh", 30, "IT", new BigDecimal("10000")));

        System.out.println("== BEFORE RAISE ==");
        staff.forEach(Employee::showInfo);

        staff.forEach(e -> e.raiseSalary(15));

        System.out.println("== AFTER RAISE ==");
        staff.forEach(Employee::showInfo);

        try {
            staff.get(0).raiseSalary(-5);
        } catch (IllegalArgumentException ex) {
            System.out.println("Rejected: " + ex.getMessage());
        }
        // staff.get(0).name;     // lỗi biên dịch: name has private access in lab04.model.Employee
        // staff.get(0).salary;   // lỗi biên dịch tương tự
    }
}
```

```text
== BEFORE RAISE ==
Name: Lan
Age: 25
Department: Sales
Salary: 8000
Company: ABC Corporation
-------------------------
Name: Minh
Age: 30
Department: IT
Salary: 10000
Company: ABC Corporation
-------------------------
== AFTER RAISE ==
Name: Lan
...
Salary: 9200.00
...
Name: Minh
...
Salary: 11500.00
...
Rejected: percent must be > 0, got -5.0
```

Giải thích các lựa chọn:

- Đề cho constructor 4 tham số nhưng class có 5 field, và output mẫu cho thấy mọi nhân viên đều thuộc "ABC Corporation". Mình dùng constructor chaining: constructor 4 tham số gọi `this(..., DEFAULT_COMPANY)`. Nếu giá trị đó **luôn** giống nhau cho mọi object thì nó nên là hằng `static final`; ở đây công ty có thể khác nhau sau này, nên vẫn là field của instance, chỉ có giá trị mặc định.
- Đề đặt tên `raiseSalary(double amount)` nhưng lại "tăng 15%": tên tham số nói một đằng, hành vi một nẻo. Mình đặt lại là `raiseSalary(double percent)` và gọi với `15`. Tên tham số là một phần của API.
- Đầu vào sai thì ném `IllegalArgumentException` chứ không lặng lẽ bỏ qua; người gọi biết ngay mình sai.
- Không có `setSalary`: lương chỉ đổi qua hành vi `raiseSalary`, đó mới là đóng gói (xem [phần 3](/posts/ke-thua-dong-goi-va-da-hinh)). Tiền dùng `BigDecimal`, làm tròn 2 chữ số.
- Constructor gọi các setter để dùng chung phần kiểm tra. Điều này chỉ an toàn vì class là `final`: nếu lớp con override được setter, constructor sẽ gọi bản của lớp con khi lớp con chưa khởi tạo xong (xem [phần 4](/posts/abstract-class-va-interface)).

Kết quả bài thử access modifier, từ class `Main` ở package `lab04.app` (khác package, không phải lớp con) truy cập field của một `Employee` khai báo đủ bốn mức:

| Field | Biên dịch được? | Thông báo của `javac` |
| --- | --- | --- |
| `private String name` | Không | `name has private access in Employee` |
| `int age` (default) | Không | `age is not public in Employee; cannot be accessed from outside package` |
| `protected String department` | Không | `department has protected access in Employee` |
| `public double salary` | Có | |

:::pitfall[`protected` ở package khác chỉ dùng được qua tham chiếu kiểu lớp con]{level=mid}
Lớp con nằm ở package khác đọc được field `protected` của lớp cha qua `this` (hoặc qua biến có kiểu là chính lớp con), nhưng **không** đọc được qua một biến có kiểu lớp cha:

```java
package test;
class Sub extends model.Emp {
    void f(model.Emp other) {
        System.out.println(this.department);   // OK
        System.out.println(other.department);  // lỗi: department has protected access in Emp
    }
}
```

Lý do: `protected` cho lớp con quyền với phần "của chính nó" trong cây kế thừa, không phải quyền đọc mọi object của lớp cha. Trong cùng package thì không có giới hạn này, vì `protected` bao gồm luôn quyền package.
:::

Một senior sẽ sửa thêm: tuổi nên tính từ `LocalDate birthDate` (lưu số tuổi thì sang năm là sai); công ty nên là tham chiếu tới entity `Company` chứ không phải chuỗi; tăng lương là nghiệp vụ cần audit (ai duyệt, khi nào, mức cũ và mới), nên thuộc về một service và được lưu lịch sử, thay vì chỉ ghi đè một field; và `showInfo()` in thẳng ra console nên đổi thành `toString()` hoặc trả về DTO để test được.

## Câu hỏi phỏng vấn

### Junior

:::interview[Class và object khác nhau thế nào?]{level=junior}
Class là bản thiết kế, định nghĩa các field và method. Object là một instance cụ thể được tạo từ class bằng `new`, có trạng thái riêng nằm trên heap. Một class có thể tạo ra nhiều object.
:::

:::interview[Constructor khác method thường ở những điểm nào? Default constructor xuất hiện khi nào?]{level=junior}
Constructor trùng tên với class, không có kiểu trả về, và chỉ chạy khi tạo object. Compiler chỉ tự sinh constructor không tham số khi class **không khai báo constructor nào**. Đã viết một constructor có tham số mà vẫn cần constructor không tham số thì phải tự viết thêm.
:::

:::interview[Bốn access modifier trong Java là gì?]{level=junior}
`private` chỉ dùng được trong class; default (package-private) dùng được trong cùng package; `protected` dùng được trong cùng package và ở lớp con; `public` dùng được ở mọi nơi. Class top-level chỉ được là `public` hoặc default.
:::

:::interview[Method static gọi trực tiếp được method instance không? Vì sao `main` là static?]{level=junior}
Không gọi trực tiếp được: method static không gắn với object nào nên không có `this`; muốn gọi method instance thì phải có một object (`new App().run()`). `main` là static vì JVM gọi nó khi chưa có object nào của class. Chiều ngược lại thì thoải mái: method instance gọi method static bình thường. Biến static chỉ có một bản cho cả class, được khởi tạo một lần khi class được nạp.
:::

### Mid

:::interview[`protected` cho phép truy cập từ đâu? Lớp con ở package khác đọc field `protected` qua một biến kiểu lớp cha được không?]{level=mid}
`protected` = quyền package-private cộng với lớp con ở package khác. Trong cùng package, mọi class đều đọc được như mức default. Lớp con ở package khác chỉ truy cập được qua `this` hoặc qua tham chiếu có kiểu là chính lớp con đó; qua một biến kiểu lớp cha (`Parent other`) là lỗi `has protected access`. Vì mở cả package, `protected` rộng hơn nhiều người nghĩ; thường nên để field `private` và chỉ mở method `protected` cho lớp con.
:::

### Senior

:::interview[Static mutable state gây ra vấn đề gì trong một ứng dụng Spring?]{level=senior}
Đó là trạng thái toàn cục dùng chung giữa mọi request và thread: dễ có race condition, khó test (dữ liệu rò từ test này sang test khác, không mock được), gây rò rỉ bộ nhớ khi map cứ lớn dần, và trong môi trường nhiều classloader có thể không giải phóng được. Nên dùng bean singleton do container quản lý, dùng cache có giới hạn (Caffeine), hoặc đưa trạng thái ra kho bên ngoài như Redis hay database.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng khi phỏng vấn |
| --- | --- | --- | --- |
| instance | /ˈɪnstəns/ | thể hiện cụ thể của một class | "Each instance has its own copy of the instance fields." |
| constructor chaining | /kənˈstrʌktər ˈtʃeɪnɪŋ/ | constructor gọi lẫn nhau qua this()/super() | "Constructor chaining keeps validation in one place." |
| invariant | /ɪnˈveriənt/ | ràng buộc luôn đúng | "The constructor enforces the invariant that the denominator is never zero." |
| access modifier | /ˈækses ˈmɑːdɪfaɪər/ | phạm vi truy cập | "I start with the most restrictive access modifier and widen it only when needed." |
| package-private | | phạm vi trong package | "Package-private classes keep implementation details out of the public API." |
| namespace | /ˈneɪmspeɪs/ | không gian tên | "Packages give each class a namespace, so two classes can share a simple name." |
| static member | /ˈstætɪk ˈmembər/ | thành viên thuộc về class | "A static member is shared by all instances and has no `this`." |
| default constructor | /dɪˈfɔːlt kənˈstrʌktər/ | constructor mặc định do compiler sinh | "Once you declare any constructor, the default constructor disappears." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer) và tài liệu Java Core của Hỏi Dân IT, cộng thêm kiến thức tự tìm hiểu, viết lại theo cách hiểu của mình. Sách tham khảo của slide: Y. Daniel Liang, *Introduction to Java Programming and Data Structures* (bản 11), nhiều sơ đồ trong slide lấy từ sách này.
