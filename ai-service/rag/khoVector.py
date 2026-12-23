"""Kho vector Chroma (persistent) lưu các đoạn quy chế đã nhúng.

Mỗi model embedding một collection riêng (số chiều khác nhau), tên suy ra từ tên model.
id đoạn = "<taiLieuId>-<thuTu>"; metadata giữ taiLieuId, maTaiLieu, tieuDe, dieu, khoan (0 = không có).
"""

import hashlib
import re
import threading
from pathlib import Path

from cauHinh import layCauHinh

_khoa = threading.Lock()
_boNhoClient: dict[str, object] = {}


class LoiKhoVector(Exception):
    """Chroma lỗi (thư mục không ghi được, dữ liệu hỏng...)."""


def _tenCollection(moHinh: str) -> str:
    rutGon = re.sub(r"[^a-zA-Z0-9]+", "-", moHinh).strip("-")[:40] or "mac-dinh"
    return f"quyChe-{rutGon}-{hashlib.sha1(moHinh.encode()).hexdigest()[:8]}"


def _layCollection():
    cauHinh = layCauHinh()
    duongDan = str(Path(cauHinh.duongDanChroma))
    try:
        import chromadb
        from chromadb.config import Settings

        with _khoa:
            if duongDan not in _boNhoClient:
                Path(duongDan).mkdir(parents=True, exist_ok=True)
                _boNhoClient[duongDan] = chromadb.PersistentClient(
                    path=duongDan, settings=Settings(anonymized_telemetry=False, allow_reset=False)
                )
            client = _boNhoClient[duongDan]
        return client.get_or_create_collection(
            name=_tenCollection(cauHinh.moHinhNhung), metadata={"hnsw:space": "cosine", "moHinh": cauHinh.moHinhNhung}
        )
    except Exception as loi:
        raise LoiKhoVector("Không mở được kho vector") from loi


def layTatCaNoiDung() -> tuple[int, list[str]]:
    """(số đoạn, nội dung mọi đoạn): nguồn từ vựng để khôi phục dấu câu hỏi (rag/chuanHoaCauHoi.py)."""
    collection = _layCollection()
    try:
        soDoan = collection.count()
        if not soDoan:
            return 0, []
        return soDoan, list(collection.get(include=["documents"]).get("documents") or [])
    except Exception as loi:
        raise LoiKhoVector("Không đọc được kho vector") from loi


def thayDoanTaiLieu(taiLieuId: int, maTaiLieu: str, tieuDe: str, doan: list, vectors: list[list[float]]) -> None:
    """Lập lại chỉ mục một tài liệu: upsert đoạn mới trước, sau đó mới xóa đoạn cũ thừa
    (ghi lỗi giữa chừng không làm mất chỉ mục cũ)."""
    collection = _layCollection()
    try:
        idMoi = {f"{taiLieuId}-{d.thuTu}" for d in doan}
        if doan:
            collection.upsert(
                ids=[f"{taiLieuId}-{d.thuTu}" for d in doan],
                embeddings=vectors,
                documents=[d.noiDung for d in doan],
                metadatas=[
                    {
                        "taiLieuId": taiLieuId,
                        "maTaiLieu": maTaiLieu,
                        "tieuDe": tieuDe,
                        "dieu": d.dieu or 0,
                        "tenDieu": d.tenDieu,
                        "khoan": d.khoan or 0,
                        "thuTu": d.thuTu,
                    }
                    for d in doan
                ],
            )
        idCu = collection.get(where={"taiLieuId": taiLieuId}, include=[])["ids"]
        thua = [i for i in idCu if i not in idMoi]
        if thua:
            collection.delete(ids=thua)
    except Exception as loi:
        raise LoiKhoVector("Không ghi được chỉ mục vào kho vector") from loi


def xoaTaiLieu(taiLieuId: int) -> int:
    """Xóa mọi đoạn của tài liệu; trả số đoạn đã xóa (0 nếu chưa từng lập chỉ mục)."""
    collection = _layCollection()
    try:
        ids = collection.get(where={"taiLieuId": taiLieuId}, include=[])["ids"]
        if ids:
            collection.delete(ids=ids)
        return len(ids)
    except Exception as loi:
        raise LoiKhoVector("Không xóa được chỉ mục trong kho vector") from loi


def thongKeTaiLieu() -> dict[int, int]:
    """{taiLieuId: số đoạn} của mọi tài liệu đã lập chỉ mục."""
    collection = _layCollection()
    try:
        thongKe: dict[int, int] = {}
        for meta in collection.get(include=["metadatas"])["metadatas"]:
            tid = int(meta["taiLieuId"])
            thongKe[tid] = thongKe.get(tid, 0) + 1
        return thongKe
    except Exception as loi:
        raise LoiKhoVector("Không đọc được kho vector") from loi


def _maTheoTaiLieu() -> dict[int, set[str]]:
    """{taiLieuId: các maTaiLieu đang có trong kho} (>1 mã khi id bị cấp lại mà chưa lập lại chỉ mục hết)."""
    collection = _layCollection()
    try:
        ketQua: dict[int, set[str]] = {}
        for meta in collection.get(include=["metadatas"])["metadatas"]:
            ketQua.setdefault(int(meta["taiLieuId"]), set()).add(meta.get("maTaiLieu"))
        return ketQua
    except Exception as loi:
        raise LoiKhoVector("Không đọc được kho vector") from loi


def donDepMoCoi(taiLieuIdsHienCo: set[int], maTheoId: dict[int, str] | None = None) -> list[int]:
    """Xóa đoạn của tài liệu không còn trong CSDL (VD xóa bản ghi lúc ai-service tắt); trả danh sách id đã dọn.

    Chỉ dọn id ≤ id lớn nhất trong ảnh chụp: tài liệu tải lên SAU lúc Express chụp danh sách (id tự tăng lớn hơn)
    không bị xóa nhầm khi hai lượt lập chỉ mục chạy chen nhau.
    maTheoId {id: maTaiLieu}: dọn thêm id còn trong CSDL nhưng vector mang mã khác (id bị cấp lại sau khoiTaoCsdl)."""
    if not taiLieuIdsHienCo:
        return []
    idLonNhat = max(taiLieuIdsHienCo)

    def laMoCoi(tid: int, cacMa: set[str]) -> bool:
        if tid > idLonNhat:
            return False
        if tid not in taiLieuIdsHienCo:
            return True
        return maTheoId is not None and tid in maTheoId and cacMa != {maTheoId[tid]}

    daDon = [tid for tid, cacMa in _maTheoTaiLieu().items() if laMoCoi(tid, cacMa)]
    for tid in daDon:
        xoaTaiLieu(tid)
    return daDon


def timKiem(vector: list[float], soLuong: int = 5, taiLieuIdsHienCo: list[int] | set[int] | None = None) -> list[dict]:
    """Các đoạn gần câu hỏi nhất, kèm diem = độ tương đồng cosine (1 - khoảng cách), giảm dần.

    taiLieuIdsHienCo: khi truyền, lọc thẳng bằng Chroma `where` để vector mồ côi không chiếm top N che tài liệu thật."""
    collection = _layCollection()
    try:
        where = None
        if taiLieuIdsHienCo is not None:
            dsId = [int(i) for i in taiLieuIdsHienCo]
            if not dsId:
                return []
            where = {"taiLieuId": {"$in": dsId}}
            soDoan = len(collection.get(where=where, include=[])["ids"])
        else:
            soDoan = collection.count()
        if soDoan == 0:
            return []
        kq = collection.query(
            query_embeddings=[vector],
            n_results=min(soLuong, soDoan),
            where=where,
            include=["documents", "metadatas", "distances"],
        )
    except Exception as loi:
        raise LoiKhoVector("Không truy vấn được kho vector") from loi
    ketQua = []
    for noiDung, meta, khoangCach in zip(kq["documents"][0], kq["metadatas"][0], kq["distances"][0]):
        ketQua.append(
            {
                "taiLieuId": int(meta["taiLieuId"]),
                "maTaiLieu": meta["maTaiLieu"],
                "tieuDe": meta["tieuDe"],
                "dieu": int(meta["dieu"]) or None,
                "tenDieu": meta.get("tenDieu", ""),
                "khoan": int(meta["khoan"]) or None,
                "noiDung": noiDung,
                "diem": round(1.0 - float(khoangCach), 4),
            }
        )
    return ketQua
