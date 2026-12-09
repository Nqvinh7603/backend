// Constant time: MessageDigest.isEqual always looks at every byte.
private static boolean signatureMatches(String expected, String actual) {
    byte[] actualBytes;
    try {
        actualBytes = Base64.getUrlDecoder().decode(actual);
    } catch (IllegalArgumentException e) {
        return false;
    }
    byte[] expectedBytes = Base64.getUrlDecoder().decode(expected);
    return MessageDigest.isEqual(expectedBytes, actualBytes);
}
