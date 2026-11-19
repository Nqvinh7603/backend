// Trang đã đổi tên miền: giữ nguyên đường dẫn và query khi chuyển sang notes.vinhnq.com.
export default {
  fetch(request) {
    const url = new URL(request.url);
    url.hostname = "notes.vinhnq.com";
    return Response.redirect(url.toString(), 301);
  },
};
