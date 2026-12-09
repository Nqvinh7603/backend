# The signature is compared with String.equals

`String.equals` stops at the first different character, so the time a rejection takes depends on how many leading characters of the forged signature are right. In theory an attacker can find a valid HMAC character by character by measuring response times. Over a network, jitter makes this hard to exploit, which is why it is minor here, but it is the textbook mistake every security review flags for MAC checks, and the fix costs one line.

Fix: compare in constant time on the decoded bytes: `MessageDigest.isEqual(expectedBytes, Base64.getUrlDecoder().decode(actual))`. `isEqual` looks at every byte whatever the input. A maintained JWT library (Nimbus, used by Spring Security) already does this.
