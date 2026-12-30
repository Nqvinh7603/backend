import java.util.*;

public class Main {
  public static void main(String[] args) {
    Scanner nhap = new Scanner(System.in);
    Map<String, Integer> soLan = new HashMap<>();
    List<String> thuTu = new ArrayList<>();
    while (nhap.hasNext()) {
      String tu = nhap.next();
      if (!soLan.containsKey(tu)) {
        thuTu.add(tu);
      }
      soLan.put(tu, soLan.getOrDefault(tu, 0) + 1);
    }
    for (String tu : thuTu) {
      System.out.println(tu + ": " + soLan.get(tu));
    }
  }
}
