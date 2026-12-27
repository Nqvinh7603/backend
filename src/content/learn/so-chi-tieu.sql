-- Sổ chi tiêu: dữ liệu mẫu cho các bài SQL của lộ trình "Học từ số 0" (vi và en dùng chung).
-- scripts/learn/check.mjs nạp file này vào một database mới trước khi chạy các khối `sql run` của mỗi bài.
-- Cú pháp PostgreSQL 19, chạy được cả trên PGlite.

CREATE TABLE category (
    id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL UNIQUE
);

-- amount là số đồng, kiểu bigint: tiền đồng không dùng phần lẻ nên số nguyên là đủ và cộng luôn đúng tuyệt đối.
-- integer chỉ tới khoảng 2,1 tỷ, một khoản mua nhà đã vượt; bigint tới khoảng 9 tỷ tỷ.
CREATE TABLE expense (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_id bigint REFERENCES category (id),        -- NULL = chưa xếp nhóm
    spent_on    date   NOT NULL,
    note        text,                                   -- NULL = không ghi chú
    amount      bigint NOT NULL CHECK (amount > 0)
);

INSERT INTO category (name) VALUES
    ('Ăn uống'),    -- 1
    ('Đi lại'),     -- 2
    ('Nhà ở'),      -- 3
    ('Giải trí'),   -- 4
    ('Sức khoẻ');   -- 5, chưa có khoản chi nào

INSERT INTO expense (category_id, spent_on, note, amount) VALUES
    (3,    '2026-12-01', 'Tiền phòng tháng 12', 3200000),
    (2,    '2026-12-01', 'Đổ xăng',               80000),
    (1,    '2026-12-02', 'Phở bò',                50000),
    (1,    '2026-12-05', 'Đi chợ cuối tuần',     320000),
    (4,    '2026-12-05', 'Vé xem phim',           95000),
    (1,    '2026-12-07', 'Cà phê sáng',           35000),
    (3,    '2026-12-08', 'Tiền điện',            412000),
    (NULL, '2026-12-10', 'Mừng cưới',            500000),
    (2,    '2026-12-12', 'Gửi xe tháng 12',      120000),
    (1,    '2026-12-14', NULL,                    45000),
    (1,    '2026-12-16', 'Mua cà phê hạt',       180000),
    (4,    '2026-12-19', 'Hát karaoke',          250000),
    (2,    '2026-12-20', 'Vé xe về quê',         280000),
    (NULL, '2026-12-22', 'Quà Giáng sinh',       150000);
