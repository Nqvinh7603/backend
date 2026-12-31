public class Main {
  static class SinhVien {
    String ten;
    int diem;

    SinhVien(String ten, int diem) {
      this.ten = ten;
      this.diem = diem;
    }
  }

  public static void main(String[] args) {
    SinhVien an = new SinhVien("An", 7);
    SinhVien banSao = an;
    banSao.diem = 10;
    System.out.println(an.diem);

    SinhVien binh = new SinhVien("An", 7);
    System.out.println(an == binh);
  }
}
