enum ImageType {
    PNG("png"), JPEG("jpg"), WEBP("webp");

    final String extension;

    ImageType(String extension) {
        this.extension = extension;
    }

    // Decide from the bytes, not from the client's Content-Type header.
    static ImageType detect(MultipartFile file) throws IOException {
        try (InputStream in = file.getInputStream()) {
            byte[] head = in.readNBytes(12);
            if (head.length >= 8 && head[0] == (byte) 0x89 && head[1] == 'P' && head[2] == 'N' && head[3] == 'G') return PNG;
            if (head.length >= 3 && head[0] == (byte) 0xFF && head[1] == (byte) 0xD8 && head[2] == (byte) 0xFF) return JPEG;
            if (head.length >= 12 && new String(head, 0, 4, US_ASCII).equals("RIFF")
                    && new String(head, 8, 4, US_ASCII).equals("WEBP")) return WEBP;
        }
        throw new InvalidAvatarException("Only PNG, JPEG or WebP images are allowed");
    }
}
// Serve /avatars/** with X-Content-Type-Options: nosniff (ideally from a separate user-content domain).
