package com.vinhnq.api.bugreport.domain;

/** A validated image ({@link ScreenshotImage#parse}): PNG, JPEG or WebP, metadata stripped where we can. */
public record Screenshot(String contentType, byte[] bytes) {

}
