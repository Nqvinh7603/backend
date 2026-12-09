// Never use the client's filename: generate it, with the extension from the verified type.
String extension = ImageType.detect(file).extension(); // "png" | "jpg" | "webp", see trusted-content-type
Path userDir = avatarDir.resolve(Long.toString(userId)).normalize();
Path target = userDir.resolve("avatar-" + UUID.randomUUID() + "." + extension).normalize();
if (!target.startsWith(userDir)) {
    throw new InvalidAvatarException("Invalid path");
}
Files.createDirectories(userDir);
file.transferTo(target);

user.setAvatarUrl("/avatars/" + userId + "/" + target.getFileName());
