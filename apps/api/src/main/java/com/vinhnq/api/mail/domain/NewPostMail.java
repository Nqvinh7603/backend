package com.vinhnq.api.mail.domain;

/**
 * The post a newsletter mail announces, with absolute URLs.
 *
 * @param coverUrl a PNG/JPEG cover (WebP does not render in Outlook for Windows), or null for none
 * @param coverDarkUrl the dark variant, swapped in by clients that honour prefers-color-scheme; may be null
 */
public record NewPostMail(String title, String description, String postUrl, String coverUrl, String coverDarkUrl) {
}
