---
title: "SQL & tối ưu truy vấn"
description: "Câu lệnh SQL, JOIN, NULL, window function, CTE, index, đọc execution plan, phân trang và connection pool."
order: 100
concise: true
subtopics:
  - id: sql-basics
    title: "SQL cơ bản"
    description: "DDL/DML, khoá, thứ tự thực thi, GROUP BY, UNION, view, stored procedure và trigger."
  - id: joins-subqueries
    title: "JOIN, NULL và subquery"
    description: "Các loại JOIN, ON với WHERE, fan-out, bẫy NULL, EXISTS và IN."
  - id: window-cte-classics
    title: "Window function, CTE và bài kinh điển"
    description: "ROW_NUMBER, CTE, lương cao thứ N, top-N mỗi nhóm, dòng trùng, cây."
  - id: indexes
    title: "Index"
    description: "B+tree, sargable, composite, covering, clustered và thêm index lên bảng lớn."
  - id: query-tuning
    title: "Đọc plan và tối ưu truy vấn"
    description: "EXPLAIN, ước lượng dòng, thuật toán join, phân trang, query chậm và tìm kiếm trên bảng lớn."
  - id: connection-pool
    title: "Connection pool"
    description: "HikariCP, cạn pool, tìm connection leak và chọn kích thước pool."
  - id: oracle
    tier: extended
    title: "Oracle"
    description: "Chuỗi rỗng là NULL, ROWNUM, VARCHAR2 theo byte, MERGE, DDL tự commit, bind variable, undo với ORA-01555 và foreign key thiếu index."
---
