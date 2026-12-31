import java.util.*;

public class Main {
  static void themHang(List<String> ds, String mon) {
    ds = new ArrayList<>();
    ds.add(mon);
    System.out.println("Trong hàm: " + ds.size() + " món");
  }

  public static void main(String[] args) {
    List<String> gio = new ArrayList<>();
    themHang(gio, "Sách");
    themHang(gio, "Bút");
    System.out.println("Trong main: " + gio);
  }
}
