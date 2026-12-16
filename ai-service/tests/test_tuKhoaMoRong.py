"""Rà soát G4: bộ câu mẫu cho lớp lọc ý định tạo đơn bằng từ khóa (tuKhoa.coYDinhTaoDon).

Lớp lọc chỉ quyết định có gọi LLM-có-tool hay đi thẳng RAG: câu tạo đơn bị SÓT là lỗi (không soạn được đơn),
câu quy chế bị khớp NHẦM chỉ tốn thêm một lượt LLM. Thêm câu mới vào đây khi gặp cách nói mới."""

import pytest

from functionCalling.tuKhoa import coYDinhTaoDon

CAU_TAO_DON = [
    "Tôi muốn xin nghỉ phép ngày mai",
    "cho em off chiều nay nhé",
    "Xin off thứ 6 tuần này",
    "em nghỉ sáng mai được không",
    "Chiều nay em xin nghỉ buổi chiều",
    "Hôm qua em quên quẹt thẻ lúc về",
    "máy chấm công hỏng nên em không chấm được",
    "em xin về sớm hôm nay",
    "đăng ký phép năm từ 20/12",
    "Em bị ốm, không đi làm được",
    "nghỉ từ 22/12 đến 24/12",
    "sửa giờ vào ngày 10/12 giúp em",
    "dk nghi 2 ngay",
]

CAU_KHONG_TAO_DON = [
    "Công ty trả lương ngày nào?",
    "Quy định về văn phòng (office) làm việc mấy giờ?",
    "Thưởng KPI tính thế nào?",
    "Ai là người duyệt khen thưởng?",
]


@pytest.mark.parametrize("cauHoi", CAU_TAO_DON)
def test_nhan_ra_y_dinh_tao_don(cauHoi):
    assert coYDinhTaoDon(cauHoi)


@pytest.mark.parametrize("cauHoi", CAU_KHONG_TAO_DON)
def test_cau_hoi_quy_che_di_thang_rag(cauHoi):
    assert not coYDinhTaoDon(cauHoi)
