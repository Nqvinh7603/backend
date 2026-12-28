// Phần chung của mọi nhân viên. Mỗi loại nhân viên tự trả lời salary().
abstract class Employee {
    final String name;
    final int baseSalary;

    Employee(String name, int baseSalary) {
        this.name = name;
        this.baseSalary = baseSalary;
    }

    abstract int salary();

    String payslip() {
        return name + ": " + salary() + " đồng";
    }
}

// Nhân viên văn phòng: đã viết sẵn, bạn xem làm mẫu.
class OfficeWorker extends Employee {
    OfficeWorker(String name, int baseSalary) {
        super(name, baseSalary);
    }

    @Override
    int salary() {
        return baseSalary;
    }
}

// Nhân viên giao hàng: lương cơ bản cộng tiền theo chuyến.
class Shipper extends Employee {
    final int trips;

    Shipper(String name, int baseSalary, int trips) {
        super(name, baseSalary);
        this.trips = trips;
    }

    @Override
    int salary() {
        if (trips <= 100) {
            return baseSalary + trips * 15000;
        }
        return baseSalary + 100 * 15000 + (trips - 100) * 20000;
    }
}

// Phần dưới đọc dữ liệu và in phiếu lương. Bạn không cần sửa.
void main() {
    int count = Integer.parseInt(IO.readln());
    Employee[] employees = new Employee[count];
    for (int i = 0; i < count; i++) {
        String kind = IO.readln();
        String name = IO.readln();
        int baseSalary = Integer.parseInt(IO.readln());
        if (kind.equals("VP")) {
            employees[i] = new OfficeWorker(name, baseSalary);
        } else {
            int trips = Integer.parseInt(IO.readln());
            employees[i] = new Shipper(name, baseSalary, trips);
        }
    }
    for (int i = 0; i < count; i++) {
        IO.println(employees[i].payslip());
    }
}
