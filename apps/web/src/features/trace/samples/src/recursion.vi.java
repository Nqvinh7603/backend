public class Main {
  static int giaiThua(int n) {
    if (n <= 1) {
      return 1;
    }
    return n * giaiThua(n - 1);
  }

  public static void main(String[] args) {
    int ketQua = giaiThua(4);
    System.out.println(ketQua);
  }
}
