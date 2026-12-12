(function () {
    "use strict";

    const endpoint = "http://localhost:8080/api/v1/admin/shipper-reviews";
    const body = document.getElementById("reviews-body");
    const count = document.getElementById("reviews-count");
    const pageLabel = document.getElementById("reviews-page");
    const previous = document.getElementById("reviews-previous");
    const next = document.getElementById("reviews-next");
    const retry = document.getElementById("reviews-retry");
    let page = 0;
    let requestedPage = 0;
    let busy = false;
    let reloadQueued = false;
    let realtimeConnection = null;

    function showStatus(message) {
        const cell = document.createElement("td");
        cell.colSpan = 6;
        cell.className = "reviews-empty";
        cell.setAttribute("role", "status");
        cell.textContent = message;
        const row = document.createElement("tr");
        row.appendChild(cell);
        body.replaceChildren(row);
    }

    async function request(pageNumber, refresh = true) {
        const token = localStorage.getItem("adminAccessToken");
        if (!token) {
            window.location.replace("../login.html");
            throw new Error("Vui lòng đăng nhập lại.");
        }
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 15000);
        try {
            const response = await fetch(`${endpoint}?page=${pageNumber}&size=20`, {
                headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
                signal: controller.signal
            });
            if (response.status === 401 && refresh && window.FCA_ADMIN_AUTH) {
                await window.FCA_ADMIN_AUTH.refreshAccessToken();
                return request(pageNumber, false);
            }
            const payload = await response.json().catch(() => null);
            if (response.status === 403) {
                throw new Error("Bạn không có quyền xem đánh giá shipper.");
            }
            if (response.status === 401) {
                throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
            }
            if (!response.ok) {
                throw new Error(payload?.message || "Không thể tải đánh giá shipper.");
            }
            const data = payload?.data;
            if (!data || !Array.isArray(data.content) || !Number.isInteger(data.number)
                || !Number.isInteger(data.totalPages) || !Number.isInteger(data.totalElements)) {
                throw new Error("Dữ liệu đánh giá shipper trả về không hợp lệ.");
            }
            return data;
        } finally {
            window.clearTimeout(timeout);
        }
    }

    function formatDate(value) {
        if (!value) return "—";
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("vi-VN");
    }

    function reviewRow(review) {
        const row = document.createElement("tr");
        [review.shipperName, review.customerName, review.orderId,
            review.rating == null ? "—" : `${review.rating}/5`, review.comment,
            formatDate(review.createdAt)].forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value == null || value === "" ? "—" : String(value);
            row.appendChild(cell);
        });
        return row;
    }

    async function load(pageNumber, silent = false) {
        if (busy) {
            reloadQueued = true;
            return;
        }
        busy = true;
        requestedPage = pageNumber;
        previous.disabled = next.disabled = true;
        retry.hidden = true;
        if (!silent) {
            pageLabel.textContent = "";
            count.textContent = "Đang tải đánh giá...";
        }
        body.setAttribute("aria-busy", "true");
        if (!silent) showStatus("Đang tải đánh giá...");
        try {
            const data = await request(pageNumber);
            page = data.number;
            count.textContent = `Tổng cộng ${data.totalElements} đánh giá`;
            if (data.content.length === 0) {
                showStatus("Chưa có đánh giá nhân viên giao hàng nào trong trang này.");
            } else {
                body.replaceChildren(...data.content.map(reviewRow));
            }
            pageLabel.textContent = data.totalPages ? `Trang ${page + 1} / ${data.totalPages}` : "";
            previous.disabled = page <= 0;
            next.disabled = page + 1 >= data.totalPages;
        } catch (error) {
            count.textContent = "Không tải được danh sách đánh giá";
            showStatus(error.name === "AbortError"
                ? "Yêu cầu quá thời gian chờ. Vui lòng thử lại."
                : error instanceof TypeError
                    ? "Không kết nối được máy chủ. Vui lòng thử lại."
                    : error.message);
            retry.hidden = false;
        } finally {
            busy = false;
            body.setAttribute("aria-busy", "false");
            if (reloadQueued) {
                reloadQueued = false;
                window.queueMicrotask(() => load(page, true));
            }
        }
    }

    function initializeRealtime() {
        if (realtimeConnection || !window.FCA_ORDER_REALTIME) return;
        realtimeConnection = window.FCA_ORDER_REALTIME.connect({
            connectionKey: "admin-shipper-reviews",
            apiOrigin: new URL(endpoint).origin,
            getToken: () => localStorage.getItem("adminAccessToken"),
            destinations: () => ["/topic/admin/reviews"],
            onEvent: event => {
                if (event?.type !== "REVIEW_CREATED" || event.reviewType !== "SHIPPER") return;
                load(page, true);
            },
            onConnected: reconnected => {
                if (reconnected) load(page, true);
            },
            onAuthError: () => {
                localStorage.removeItem("adminAccessToken");
                localStorage.removeItem("adminRefreshToken");
                window.location.replace("../login.html");
            }
        });
    }

    previous.addEventListener("click", () => load(page - 1));
    next.addEventListener("click", () => load(page + 1));
    retry.addEventListener("click", () => load(requestedPage));
    initializeRealtime();
    load(0);
})();
