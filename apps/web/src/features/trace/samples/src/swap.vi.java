public class Main {
  static void doiCho(int[] mang, int i, int j) {
    int tam = mang[i];
    mang[i] = mang[j];
    mang[j] = tam;
  }

  public static void main(String[] args) {
    int[] so = {5, 2, 8, 1};
    for (int i = 0; i < so.length - 1; i++) {
      int nhoNhat = i;
      for (int j = i + 1; j < so.length; j++) {
        if (so[j] < so[nhoNhat]) {
          nhoNhat = j;
        }
      }
      doiCho(so, i, nhoNhat);
    }
    System.out.println(java.util.Arrays.toString(so));
  }
}
