"""User-facing server messages in Vietnamese and English.

The browser sends its UI language in ``Accept-Language``; API clients that send
nothing get English.
"""

MESSAGES = {
    "row_out_of_range": {
        "vi": "Chỉ số hàng nằm ngoài ma trận.",
        "en": "Row index is outside the matrix.",
    },
    "job_running": {
        "vi": "Một phép tính đang chạy. Hãy dừng phép tính đó trước hoặc chờ nó xong.",
        "en": "Another computation is running. Stop it first or wait for it to finish.",
    },
    "job_missing": {
        "vi": "Kết quả đã hết hạn hoặc không tồn tại.",
        "en": "The result has expired or does not exist.",
    },
    "result_not_ready": {
        "vi": "Kết quả chưa sẵn sàng.",
        "en": "The result is not ready yet.",
    },
    "non_finite": {
        "vi": "Phép lặp sinh giá trị không hữu hạn.",
        "en": "The iteration produced a non-finite value.",
    },
    "ram_grid": {
        "vi": "Lần chạy cần khoảng {needed:.2f} GiB; RAM trống hiện tại {available:.2f} GiB. Hãy giảm n hoặc chạy trên máy có nhiều RAM hơn.",
        "en": "This run needs about {needed:.2f} GiB; only {available:.2f} GiB of RAM is free. Reduce n or run on a machine with more memory.",
    },
    "ram_network": {
        "vi": "Lần chạy cần khoảng {needed:.2f} GiB; RAM trống hiện tại {available:.2f} GiB. Hãy giảm số nút hoặc chạy trên máy có nhiều RAM hơn.",
        "en": "This run needs about {needed:.2f} GiB; only {available:.2f} GiB of RAM is free. Reduce the node count or run on a machine with more memory.",
    },
}


def language(header):
    """Pick 'vi' or 'en' from an Accept-Language header."""
    return "vi" if (header or "").strip().lower().startswith("vi") else "en"


def text(key, lang="vi", **params):
    entry = MESSAGES[key]
    return entry.get(lang, entry["vi"]).format(**params)


class AppError(ValueError):
    """An error whose message is rendered in the caller's language."""

    def __init__(self, key, **params):
        self.key, self.params = key, params
        super().__init__(text(key, "vi", **params))

    def render(self, lang):
        return text(self.key, lang, **self.params)
