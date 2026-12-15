# Smart HRM & AI Agent

Hệ thống Quản lý Doanh nghiệp Thông minh tích hợp AI Agent. Đây là đồ án tốt nghiệp của Mai Quốc Long (lớp 22T2, ĐHSPKT - ĐHĐN), GVHD: ThS. Phạm Thị Trà My.

Hệ thống số hóa vòng đời nhân sự: hồ sơ, hợp đồng, chấm công, nghỉ phép, lương, KPI, khen thưởng - kỷ luật. Trợ lý AI có ba chức năng:

- **RAG:** tra cứu quy chế, có trích dẫn nguồn.
- **Function Calling:** tạo đơn qua chat. Đơn được tạo ở trạng thái `CHO_DUYET` sau khi người dùng xác nhận.
- **Text-to-SQL:** báo cáo số liệu, chạy bằng tài khoản CSDL chỉ đọc.

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `database/` | `schema.sql` là nguồn chuẩn (MariaDB 10.4, 25 bảng). `seed.sql` chứa dữ liệu mẫu cho 5 vai trò. |
| `backend/` | ExpressJS + mysql2, phân tầng routes → middlewares → controllers → services → repositories. |
| `frontend/` | ReactJS (Vite) + Recharts. |
| `ai-service/` | Python FastAPI, gồm `rag/`, `textToSql/`, `functionCalling/`. |
| `docs/` | Tiến độ (`progress.md`), phân quyền (`phan-quyen.md`), design system, thiết kế từng chức năng. |

## Yêu cầu

Cần cài sẵn:

- Node.js 20
- Python 3.11
- MariaDB 10.4 (hoặc MySQL tương thích)

## Cài đặt và chạy

Mỗi service có tệp `.env.example`. Sao chép tệp này thành `.env` rồi điền giá trị (không commit `.env`).

```bash
# 1. Backend: cài thư viện, dựng CSDL (tạo database → schema.sql → seed.sql), chạy API ở cổng 5000
cd backend
npm install
npm run khoiTaoCsdl
npm run dev

# 2. Frontend: chạy ở http://localhost:5173 (proxy /api sang backend)
cd frontend
npm install
npm run dev

# 3. AI service: chạy ở cổng 8000
cd ai-service
pip install -r requirements.txt
python main.py
```

Ghi chú:

- `npm run khoiTaoCsdl` xóa sạch dữ liệu cũ và bị chặn khi `NODE_ENV=production`.
- `seed.sql` dùng bảng tạm `tamNgayLe` do script tạo, nên chỉ chạy được qua lệnh này, không chạy trực tiếp bằng client MySQL.
- Nếu `.env` của backend có `AI_CSDL_MAT_KHAU` (tối thiểu 12 ký tự), script tự tạo tài khoản chỉ đọc `aiReadonly` cho Text-to-SQL.
- Muốn dùng embedding cục bộ cho RAG thì cài thêm `requirements-nhung.txt`.
- Sau khi tải tài liệu quy chế, chạy `npm run lapChiMuc` trong `backend/` để lập chỉ mục cho toàn bộ tài liệu.

## Tài khoản dùng thử

Mật khẩu của mọi tài khoản là `MatKhau@123`.

| Tài khoản | Vai trò |
| --- | --- |
| `admin` | Admin |
| `giamdoc`, `giamdoc2` | giamDoc |
| `quanly`, `quanly2` | quanLy |
| `hr`, `hr2` | HR |
| `nhanvien`, `nhanvien2`, `nhanvien3`, `nhanvien4` | nhanVien |
| `nhanvien5` | Nhân viên đã nghỉ việc, tài khoản bị khóa |

Ma trận quyền chi tiết nằm ở `docs/phan-quyen.md`.

## Kiểm thử và chất lượng mã

```bash
cd backend && npm test && npm run lint     # Jest + Supertest, cần CSDL vừa dựng lại
cd frontend && npm run lint
cd ai-service && python -m pytest -q       # LLM được mock
```

CI (`.github/workflows/ci.yml`) chạy các bước trên cho mỗi pull request. Quy trình nhánh và commit xem ở `.claude/CLAUDE.md` (mục Git Workflow).
