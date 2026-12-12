
"use strict";

const STATUS_FLOW = [
    {
        code: "PENDING",
        label: "Chờ xác nhận",
        description: "Đơn hàng đang chờ nhà hàng xác nhận."
    },
    { code: "AWAITING_PAYMENT", label: "Chờ thanh toán", description: "Đơn hàng đang chờ thanh toán được xác minh." },
    {
        code: "CONFIRMED",
        label: "Đã xác nhận",
        description: "Nhà hàng đã xác nhận đơn hàng của bạn."
    },
    {
        code: "PREPARING",
        label: "Đang chuẩn bị món",
        description: "Nhà bếp đang chuẩn bị món ăn."
    },
    { code: "READY_FOR_DELIVERY", label: "Sẵn sàng giao", description: "Món ăn đã sẵn sàng và đang chờ đơn vị giao hàng." },
    {
        code: "DELIVERING",
        label: "Đang giao",
        description: "Đơn hàng đang được vận chuyển đến bạn."
    },
    {
        code: "ARRIVED",
        label: "Đã đến nơi",
        description: "Đơn hàng đã đến địa chỉ nhận."
    },
    {
        code: "COMPLETED",
        label: "Giao hàng thành công",
        description: "Đơn hàng đã được giao thành công."
    }
];

/*
 * Chỉ thêm alias cho những giá trị backend thực sự sử dụng.
 * Điều chỉnh các alias này theo enum/status trong Java.
 */
const STATUS_ALIASES = {
    WAITING_CONFIRMATION: "PENDING",
    WAITING_FOR_CONFIRMATION: "PENDING",

    CONFIRM: "CONFIRMED",
    ACCEPTED: "CONFIRMED",

    PREPARING_FOOD: "PREPARING",
    PROCESSING: "PREPARING",

    SHIPPING: "DELIVERING",
    IN_TRANSIT: "DELIVERING",

    ARRIVED_AT_DESTINATION: "ARRIVED",

    SUCCESS: "COMPLETED"
};

const STATUS_TEXT = {
    PENDING: ["Chờ xác nhận", "Đơn hàng đang chờ nhà hàng xác nhận."],
    AWAITING_PAYMENT: ["Chờ thanh toán", "Đơn hàng đang chờ thanh toán được xác minh."],
    CONFIRMED: ["Đã xác nhận", "Nhà hàng đã xác nhận đơn hàng của bạn."],
    PREPARING: ["Đang chuẩn bị món", "Nhà bếp đang chuẩn bị món ăn."],
    READY_FOR_DELIVERY: ["Sẵn sàng giao", "Món ăn đã sẵn sàng và đang chờ giao."],
    DELIVERING: ["Đang giao", "Đơn hàng đang được vận chuyển đến bạn."],
    ARRIVED: ["Chờ xác nhận nhận hàng", "Đơn hàng đã đến địa chỉ nhận. Vui lòng xác nhận sau khi bạn nhận đủ món."],
    COMPLETED: ["Giao hàng thành công", "Đơn hàng đã được giao thành công."],
    CANCELLED: ["Đã hủy", "Đơn hàng đã bị hủy."]
};

const $ = (id) => document.getElementById(id);

let isLoading = false;
let orderRefreshQueued = false;
let currentOrder = null;
let lastStatusCode = null;
let serverTimeOffset = 0;
let cancelPending = false;
let confirmReceivedPending = false;
let reviewPending = false;
let selectedReviewRating = 0;
let reviewModalPreviousFocus = null;
let reviewPointerStartedOnOverlay = false;
let shipperReviewPending = false;
let selectedShipperRating = 0;
let shipperReviewModalPreviousFocus = null;
let shipperReviewPointerStartedOnOverlay = false;
let receiveModalPreviousFocus = null;
let receivePointerStartedOnOverlay = false;
let cancelModalPreviousFocus = null;
let cancelPointerStartedOnOverlay = false;
let cancelWindowTimer = null;
let refreshAccessTokenPromise = null;
let orderRealtimeConnection = null;
const pendingOrderEvents = new Map();
const ORDER_PAGE_SIZE = 5;
let allOrders = [];
let orderListPage = 0;
let orderListFrom = "";
let orderListTo = "";

function dateKey(value) {
    if (!value) return "";
    const source = String(value);
    const localDate = source.match(/^(\d{4}-\d{2}-\d{2})/);
    if (localDate && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(source)) return localDate[1];
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(date);
}

function filteredOrders() {
    return allOrders.filter(order => {
        if (!orderListFrom && !orderListTo) return true;
        const createdDate = dateKey(order.createdAt);
        return createdDate && (!orderListFrom || createdDate >= orderListFrom)
            && (!orderListTo || createdDate <= orderListTo);
    });
}

function mergeOrderEvent(order, event) {
    if (!order || !event || String(order.id) !== String(event.orderId)) return order;
    return {
        ...order,
        status: event.status ?? order.status,
        paymentStatus: event.paymentStatus ?? order.paymentStatus
    };
}

function markRealtimeUpdated() {
    $("lastUpdated").textContent =
        "Cập nhật realtime lúc " +
        new Intl.DateTimeFormat("vi-VN", {
            hour: "2-digit", minute: "2-digit", second: "2-digit"
        }).format(new Date());
}

function updateOrderListStatus(event) {
    const item = [...document.querySelectorAll("#orderList [data-order-id]")]
        .find(element => element.dataset.orderId === String(event.orderId));
    const status = item?.querySelector("span:last-child strong");
    const statusCode = normalizeStatus(event.status);
    if (status && statusCode) status.textContent = STATUS_TEXT[statusCode]?.[0] || statusCode;
}

async function refreshAccessToken() {
    if (refreshAccessTokenPromise) return refreshAccessTokenPromise;
    refreshAccessTokenPromise = (async () => {
        const refreshToken = localStorage.getItem("userRefreshToken");
        if (!refreshToken) throw new Error("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        const origin = window.FCA_SHELL?.apiOrigin;
        if (!origin) throw new Error("Không xác định được cấu hình API dùng chung.");
        const response = await fetch(`${origin}/api/v1/auth/refresh`, {
            method: "POST",
            headers: { Accept: "application/json", "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken })
        });
        const payload = await response.json().catch(() => ({}));
        const data = payload.data ?? payload;
        if (!response.ok || !data?.accessToken) {
            localStorage.removeItem("userAccessToken");
            localStorage.removeItem("userRefreshToken");
            window.location.replace("login.html");
            throw new Error(payload.message || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }
        localStorage.setItem("userAccessToken", data.accessToken);
        if (data.refreshToken) localStorage.setItem("userRefreshToken", data.refreshToken);
        return data.accessToken;
    })();
    try { return await refreshAccessTokenPromise; }
    finally { refreshAccessTokenPromise = null; }
}

async function request(path, options = {}) {
    const origin = window.FCA_SHELL?.apiOrigin;
    if (!origin) throw new Error("Không xác định được cấu hình API dùng chung.");
    const send = (token) => fetch(`${origin}${path}`, {
        ...options,
        headers: {
            Accept: "application/json",
            ...(options.body ? { "Content-Type": "application/json" } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(options.headers || {})
        },
        cache: "no-store"
    });
    let response = await send(localStorage.getItem("userAccessToken"));
    if (response.status === 401) response = await send(await refreshAccessToken());
    const serverDate = Date.parse(response.headers.get("Date") || "");
    if (Number.isFinite(serverDate)) serverTimeOffset = serverDate - Date.now();
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || payload.error || `Không thể tải dữ liệu (HTTP ${response.status}).`);
    return payload.data ?? payload;
}

function resolveOrderImageUrl(value) {
    const raw = String(value ?? "").trim();
    if (!raw) return "";
    const normalized = raw.replace(/\\/g, "/");
    if (/^(?:https?:|data:|blob:)/i.test(normalized)) return normalized;
    const frontendPrefix = window.location.pathname.startsWith("/FE/") ? "/FE" : "";
    const imagesIndex = normalized.toLowerCase().indexOf("/images/");
    if (imagesIndex >= 0) {
        return new URL(`${frontendPrefix}/${normalized.slice(imagesIndex + 1)}`, window.location.origin).href;
    }
    if (/^(?:images\/|menuitems\/|fca test\/)/i.test(normalized)) {
        const assetPath = /^images\//i.test(normalized)
            ? normalized
            : `images/menuItems/${normalized.replace(/^menuitems\//i, "")}`;
        return new URL(`${frontendPrefix}/${assetPath}`, window.location.origin).href;
    }
    return new URL(normalized.replace(/^\/+/, ""), `${window.FCA_SHELL?.apiOrigin || "http://localhost:8080"}/`).href;
}

function renderCancelAction(order) {
    const wrapper = $("order-cancel-action");
    const button = $("cancel-order-btn");
    const hint = $("cancel-order-hint");
    if (!wrapper || !button || !hint) return;

    if (cancelWindowTimer) {
        clearTimeout(cancelWindowTimer);
        cancelWindowTimer = null;
    }
    const cancellationDeadline = Date.parse(order.cancellationDeadline || "");
    const withinWindow = Number.isFinite(cancellationDeadline)
        && Date.now() + serverTimeOffset < cancellationDeadline;
    const canCancel = getOrderStatus(order) === "PENDING" && withinWindow;

    wrapper.hidden = !canCancel;
    button.disabled = cancelPending;
    hint.textContent = canCancel ? "Bạn có thể hủy trước khi thời hạn xác nhận kết thúc." : "";
    if (canCancel) {
        const remaining = cancellationDeadline - (Date.now() + serverTimeOffset);
        cancelWindowTimer = setTimeout(() => renderCancelAction(currentOrder || order), Math.max(0, remaining));
    }
}

function renderReceivedAction(order) {
    const wrapper = $("order-received-action");
    const button = $("confirm-received-btn");
    if (!wrapper || !button) return;

    const canConfirm = getOrderStatus(order) === "ARRIVED";
    wrapper.hidden = !canConfirm;
    button.disabled = confirmReceivedPending;
    button.textContent = confirmReceivedPending ? "Đang xác nhận..." : "Đã nhận hàng";
}

function renderReviewAction(order) {
    const wrapper = $("order-review-action");
    const button = $("open-review-btn");
    if (!wrapper || !button) return;
    const canReview = getOrderStatus(order) === "COMPLETED"
        && order.reviewStatusKnown === true
        && order.reviewed !== true;
    wrapper.hidden = !canReview;
    button.disabled = reviewPending;
}

function renderShipperReviewAction(order) {
    const wrapper = $("shipper-review-action");
    const button = $("open-shipper-review-btn");
    const text = $("shipper-review-action-text");
    if (!wrapper || !button || !text) return;
    const completed = getOrderStatus(order) === "COMPLETED";
    const known = order.shipperReviewStatusKnown === true;
    const reviewed = order.shipperReviewed === true;
    const eligible = order.shipperReviewEligible === true;
    wrapper.hidden = !completed || !known || (!eligible && !reviewed);
    button.hidden = reviewed;
    button.disabled = shipperReviewPending;
    text.textContent = reviewed
        ? "Bạn đã đánh giá nhân viên giao hàng của đơn này."
        : "Chia sẻ trải nghiệm giao hàng của bạn.";
}

function selectReviewRating(rating) {
    selectedReviewRating = Number(rating) || 0;
    document.querySelectorAll(".order-review-star").forEach((button) => {
        const selected = Number(button.dataset.rating) <= selectedReviewRating;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(Number(button.dataset.rating) === selectedReviewRating));
    });
    $("order-review-rating-label").textContent = selectedReviewRating
        ? `${selectedReviewRating} sao đã được chọn`
        : "Vui lòng chọn ít nhất 1 sao";
    $("order-review-submit").disabled = reviewPending || selectedReviewRating < 1;
    $("order-review-error").hidden = true;
}

function openReviewModal() {
    if (reviewPending || !currentOrder?.id || currentOrder.reviewed === true) return;
    reviewModalPreviousFocus = document.activeElement;
    selectedReviewRating = 0;
    $("order-review-note").value = "";
    $("order-review-error").hidden = true;
    selectReviewRating(0);
    $("order-review-modal").hidden = false;
    $("order-review-modal").setAttribute("aria-hidden", "false");
    document.body.classList.add("receive-modal-open");
    document.querySelector(".order-review-star")?.focus();
}

function closeReviewModal() {
    if (reviewPending) return;
    $("order-review-modal").hidden = true;
    $("order-review-modal").setAttribute("aria-hidden", "true");
    document.body.classList.remove("receive-modal-open");
    reviewModalPreviousFocus?.focus?.();
    reviewModalPreviousFocus = null;
    if (currentOrder?.shipperReviewEligible === true && currentOrder?.shipperReviewed !== true) {
        window.setTimeout(openShipperReviewModal, 0);
    }
}

function selectShipperReviewRating(rating) {
    selectedShipperRating = Number(rating) || 0;
    document.querySelectorAll(".shipper-review-star").forEach((button) => {
        const selected = Number(button.dataset.rating) <= selectedShipperRating;
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(Number(button.dataset.rating) === selectedShipperRating));
    });
    $("shipper-review-rating-label").textContent = selectedShipperRating
        ? `${selectedShipperRating} sao đã được chọn`
        : "Vui lòng chọn ít nhất 1 sao";
    $("shipper-review-submit").disabled = shipperReviewPending || selectedShipperRating < 1;
    $("shipper-review-error").hidden = true;
}

function openShipperReviewModal() {
    if (shipperReviewPending || !currentOrder?.id
        || currentOrder.shipperReviewEligible !== true || currentOrder.shipperReviewed === true) return;
    shipperReviewModalPreviousFocus = document.activeElement;
    selectedShipperRating = 0;
    $("shipper-review-comment").value = "";
    $("shipper-review-error").hidden = true;
    selectShipperReviewRating(0);
    $("shipper-review-modal").hidden = false;
    $("shipper-review-modal").setAttribute("aria-hidden", "false");
    document.body.classList.add("receive-modal-open");
    document.querySelector(".shipper-review-star")?.focus();
}

function closeShipperReviewModal() {
    if (shipperReviewPending) return;
    $("shipper-review-modal").hidden = true;
    $("shipper-review-modal").setAttribute("aria-hidden", "true");
    document.body.classList.remove("receive-modal-open");
    shipperReviewModalPreviousFocus?.focus?.();
    shipperReviewModalPreviousFocus = null;
}

async function submitShipperReview() {
    if (shipperReviewPending || !currentOrder?.id || selectedShipperRating < 1) return;
    shipperReviewPending = true;
    const submit = $("shipper-review-submit");
    const later = $("shipper-review-later");
    submit.disabled = true;
    submit.textContent = "Đang gửi...";
    later.disabled = true;
    try {
        await request(`/api/v1/orders/${encodeURIComponent(currentOrder.id)}/shipper-review`, {
            method: "POST",
            body: JSON.stringify({
                rating: selectedShipperRating,
                comment: $("shipper-review-comment").value.trim() || null
            })
        });
        currentOrder.shipperReviewed = true;
        currentOrder.shipperReviewStatusKnown = true;
        renderShipperReviewAction(currentOrder);
        shipperReviewPending = false;
        closeShipperReviewModal();
        showNotice("Cảm ơn bạn đã đánh giá nhân viên giao hàng!");
    } catch (error) {
        const message = $("shipper-review-error");
        message.textContent = error.message || "Không thể gửi đánh giá shipper. Vui lòng thử lại.";
        message.hidden = false;
    } finally {
        shipperReviewPending = false;
        submit.textContent = "Gửi đánh giá";
        submit.disabled = selectedShipperRating < 1;
        later.disabled = false;
    }
}

function openPostDeliveryReviews() {
    if (currentOrder?.reviewed !== true) {
        openReviewModal();
    } else {
        openShipperReviewModal();
    }
}

async function submitOrderReview() {
    if (reviewPending || !currentOrder?.id || selectedReviewRating < 1) return;
    reviewPending = true;
    const submit = $("order-review-submit");
    const later = $("order-review-later");
    submit.disabled = true;
    submit.textContent = "Đang gửi...";
    later.disabled = true;
    try {
        await request(`/api/v1/orders/${encodeURIComponent(currentOrder.id)}/review`, {
            method: "POST",
            body: JSON.stringify({
                rating: selectedReviewRating,
                note: $("order-review-note").value.trim() || null
            })
        });
        currentOrder.reviewed = true;
        currentOrder.reviewStatusKnown = true;
        renderReviewAction(currentOrder);
        reviewPending = false;
        closeReviewModal();
        showNotice("Cảm ơn bạn đã gửi đánh giá!");
    } catch (error) {
        const message = $("order-review-error");
        message.textContent = error.message || "Không thể gửi đánh giá. Vui lòng thử lại.";
        message.hidden = false;
    } finally {
        reviewPending = false;
        submit.textContent = "Gửi đánh giá";
        submit.disabled = selectedReviewRating < 1;
        later.disabled = false;
    }
}

function setReceiveModalState(type, title, message) {
    const modal = $("receive-confirm-modal");
    const icon = $("receive-confirm-icon")?.querySelector(".material-symbols-outlined");
    const cancelButton = $("receive-confirm-cancel");
    const submitButton = $("receive-confirm-submit");
    if (!modal || !icon || !cancelButton || !submitButton) return;

    modal.classList.toggle("is-success", type === "success");
    modal.classList.toggle("is-error", type === "error");
    $("receive-confirm-title").textContent = title;
    $("receive-confirm-message").textContent = message;
    icon.textContent = type === "success" ? "check_circle" : type === "error" ? "error" : "inventory_2";
    cancelButton.textContent = type === "confirm" ? "Chưa, quay lại" : "Đóng";
    submitButton.hidden = type !== "confirm";
}

function openReceiveConfirmation() {
    if (confirmReceivedPending || !currentOrder?.id || getOrderStatus(currentOrder) !== "ARRIVED") return;
    const modal = $("receive-confirm-modal");
    if (!modal) return;

    receiveModalPreviousFocus = document.activeElement;
    setReceiveModalState(
        "confirm",
        "Xác nhận đã nhận hàng?",
        "Bạn xác nhận đã nhận đầy đủ hàng và hoàn tất đơn hàng này?"
    );
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    document.body.classList.add("receive-modal-open");
    $("receive-confirm-cancel")?.focus();
}

function closeReceiveModal() {
    if (confirmReceivedPending) return;
    const modal = $("receive-confirm-modal");
    if (!modal) return;

    modal.hidden = true;
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("receive-modal-open");
    receiveModalPreviousFocus?.focus?.();
    receiveModalPreviousFocus = null;
}

function setReceiveModalProcessing(processing) {
    const cancelButton = $("receive-confirm-cancel");
    const submitButton = $("receive-confirm-submit");
    if (cancelButton) cancelButton.disabled = processing;
    if (submitButton) {
        submitButton.disabled = processing;
        submitButton.textContent = processing ? "Đang xử lý..." : "Xác nhận đã nhận hàng";
    }
}

function showReceiveResult(success, message) {
    setReceiveModalState(
        success ? "success" : "error",
        success ? "Đã xác nhận nhận hàng" : "Không thể xác nhận",
        message
    );
    $("receive-confirm-cancel")?.focus();
}

async function confirmReceivedOrder() {
    if (confirmReceivedPending || !currentOrder?.id) return;

    confirmReceivedPending = true;
    setReceiveModalProcessing(true);
    renderReceivedAction(currentOrder);
    let confirmedSuccessfully = false;
    try {
        await request(`/api/v1/orders/${encodeURIComponent(currentOrder.id)}/confirm-received`, {
            method: "PATCH"
        });
        await fetchOrder(currentOrder.id);
        confirmedSuccessfully = true;
    } catch (error) {
        await fetchOrder(currentOrder.id);
        showReceiveResult(false, error.message || "Không thể xác nhận đã nhận hàng.");
    } finally {
        confirmReceivedPending = false;
        setReceiveModalProcessing(false);
        if (confirmedSuccessfully) {
            closeReceiveModal();
            openPostDeliveryReviews();
        } else if ($("receive-confirm-submit")?.hidden) {
            $("receive-confirm-cancel")?.focus();
        }
        if (currentOrder) renderReceivedAction(currentOrder);
    }
}

function openCancelConfirmation() {
    if (cancelPending || !currentOrder?.id) return;
    cancelModalPreviousFocus = document.activeElement;
    $("cancel-confirm-error").hidden = true;
    $("cancel-confirm-error").textContent = "";
    document.querySelectorAll('input[name="cancel-reason"]').forEach(input => { input.checked = false; });
    $("cancel-other-reason").hidden = true;
    $("cancel-other-reason-input").value = "";
    $("cancel-confirm-modal").hidden = false;
    $("cancel-confirm-modal").setAttribute("aria-hidden", "false");
    document.body.classList.add("receive-modal-open");
    $("cancel-confirm-keep").focus();
}

function closeCancelConfirmation() {
    if (cancelPending) return;
    $("cancel-confirm-modal").hidden = true;
    $("cancel-confirm-modal").setAttribute("aria-hidden", "true");
    document.body.classList.remove("receive-modal-open");
    cancelModalPreviousFocus?.focus?.();
    cancelModalPreviousFocus = null;
}

function setCancelModalProcessing(processing) {
    $("cancel-confirm-keep").disabled = processing;
    $("cancel-confirm-submit").disabled = processing;
    $("cancel-confirm-submit").textContent = processing ? "Đang hủy đơn..." : "Xác nhận hủy đơn";
}

const CANCEL_REASON_LABELS = {
    ADDRESS_CHANGE: "Muốn thay đổi địa chỉ giao hàng",
    VOUCHER_CHANGE: "Muốn thay đổi voucher",
    ITEM_CHANGE: "Muốn thay đổi món ăn",
    OTHER: "Lý do khác"
};

function selectedCancellation() {
    const selected = document.querySelector('input[name="cancel-reason"]:checked');
    if (!selected) return null;
    const reasonCode = selected.value;
    const customReason = $("cancel-other-reason-input").value.trim();
    return {
        reasonCode,
        reason: reasonCode === "OTHER" ? customReason : CANCEL_REASON_LABELS[reasonCode]
    };
}

async function cancelCurrentOrder() {
    if (cancelPending || !currentOrder?.id) return;
    const cancellation = selectedCancellation();
    if (!cancellation) {
        $("cancel-confirm-error").textContent = "Vui lòng chọn lý do hủy đơn hàng.";
        $("cancel-confirm-error").hidden = false;
        return;
    }
    if (cancellation.reasonCode === "OTHER" && !cancellation.reason) {
        $("cancel-confirm-error").textContent = "Vui lòng nhập lý do bạn muốn hủy.";
        $("cancel-confirm-error").hidden = false;
        $("cancel-other-reason-input").focus();
        return;
    }
    cancelPending = true;
    setCancelModalProcessing(true);
    renderCancelAction(currentOrder);
    try {
        const updated = await request(`/api/v1/orders/${encodeURIComponent(currentOrder.id)}/cancel`, {
            method: "PATCH",
            body: JSON.stringify(cancellation)
        });
        hideNotice();
        renderOrder(updated);
        cancelPending = false;
        setCancelModalProcessing(false);
        closeCancelConfirmation();
    } catch (error) {
        const message = error.message || "Không thể hủy đơn hàng.";
        $("cancel-confirm-error").textContent = message;
        $("cancel-confirm-error").hidden = false;
        await fetchOrder(currentOrder.id);
    } finally {
        cancelPending = false;
        setCancelModalProcessing(false);
        if (currentOrder) renderCancelAction(currentOrder);
    }
}

function getOrderIdFromUrl() {
    const params = new URLSearchParams(window.location.search);

    /*
     * URL hỗ trợ:
     * order-status.html?id=123
     * order-status.html?orderId=123
     *
     * ID phải là ID thật của đơn hàng trong hệ thống.
     */
    return params.get("orderId") || params.get("id");
}

function normalizeStatus(rawStatus) {
    if (rawStatus === null || rawStatus === undefined) {
        return "";
    }

    const value = String(rawStatus)
        .trim()
        .toUpperCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[\s-]+/g, "_");

    return STATUS_ALIASES[value] || value;
}

function formatMoney(value) {
    if (value === null || value === undefined || value === "") {
        return "--";
    }

    const amount = Number(value);

    if (!Number.isFinite(amount)) {
        return "--";
    }

    return new Intl.NumberFormat("vi-VN", {
        style: "currency",
        currency: "VND",
        maximumFractionDigits: 0
    }).format(amount);
}

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
}

function formatDate(value) {
    if (!value) {
        return "--";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return String(value);
    }

    return new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "short",
        timeStyle: "short"
    }).format(date);
}

function showNotice(message, isError = false) {
    const notice = $("notice");

    notice.textContent = message;
    notice.hidden = false;
    notice.classList.toggle("error", isError);
}

function hideNotice() {
    $("notice").hidden = true;
    $("notice").textContent = "";
    $("notice").classList.remove("error");
}

function getOrderStatus(order) {
    /*
     * Điều chỉnh các tên trường này nếu DTO backend dùng tên khác.
     * Ưu tiên trường trạng thái đơn hàng, không dùng paymentStatus
     * thay cho trạng thái giao hàng.
     */
    const rawStatus =
        order.orderStatus ??
        order.status ??
        order.order_status;

    return normalizeStatus(rawStatus);
}

function getPaymentLabel(order) {
    const status = normalizeStatus(
        order.paymentStatus ?? order.payment_status ?? ""
    );

    const labels = {
        PAID: "Đã thanh toán",
        SUCCESS: "Đã thanh toán",
        COMPLETED: "Đã thanh toán",
        UNPAID: "Chưa thanh toán",
        PENDING: "Chờ thanh toán",
        FAILED: "Thanh toán thất bại",
        CANCELLED: "Đã hủy thanh toán",
        REFUNDED: "Đã hoàn tiền",
        SIMULATED_PAID: "Đã thanh toán mô phỏng (DEV)"
    };

    return labels[status] || status || "Chưa có dữ liệu";
}

function renderStatus(statusCode) {
    const index = STATUS_FLOW.findIndex(
        (step) => step.code === statusCode
    );

    const currentIndex = index >= 0 ? index : -1;
    const currentStep = STATUS_FLOW[currentIndex];

    const badge = $("currentStatus");
    const description = $("statusDescription");

    if (!currentStep) {
        const statusText = STATUS_TEXT[statusCode];
        badge.textContent = statusText?.[0] || statusCode || "Chưa xác định";
        badge.className = "status-badge";
        description.textContent = statusText?.[1] || "Trạng thái đơn hàng chưa được xác định.";
    } else {
        badge.textContent = currentStep.label;
        badge.className = "status-badge";

        if (statusCode === "COMPLETED") {
            badge.classList.add("status-success");
        }

        description.textContent = currentStep.description;
    }

    document.querySelectorAll(".tracking-step").forEach((element, i) => {
        element.classList.remove("completed", "active", "pending");

        if (currentIndex < 0) {
            element.classList.add("pending");
            return;
        }

        if (i < currentIndex) {
            element.classList.add("completed");
        } else if (i === currentIndex) {
            element.classList.add("active");
        } else {
            element.classList.add("pending");
        }

        const icon = element.querySelector(".step-icon .material-symbols-outlined");

        if (icon && i < currentIndex) {
            icon.textContent = "check";
        } else if (icon) {
            const icons = ["schedule", "payments", "verified", "skillet", "takeout_dining", "delivery_dining", "location_on", "check_circle"];

            icon.textContent = icons[i];
        }
    });

    if (statusCode !== lastStatusCode && currentStep) {
        $("lastUpdated").textContent =
            "Trạng thái hiện tại: " + currentStep.label +
            ". Cập nhật lúc " +
            new Intl.DateTimeFormat("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
            }).format(new Date());

        lastStatusCode = statusCode;
    }
}

function renderItems(items) {
    const container = $("orderItems");
    container.replaceChildren();

    if (!Array.isArray(items) || items.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "Đơn hàng chưa có dữ liệu món ăn.";
        container.appendChild(empty);
        $("itemCount").textContent = "0 món";
        return;
    }

    let totalQuantity = 0;

    items.forEach((item) => {
        const name =
            item.itemName ??
            item.productName ??
            item.name ??
            item.foodName ??
            item.product?.name ??
            "Sản phẩm";

        const quantity = Number(item.quantity ?? item.qty ?? 1);
        const unitPrice = Number(
            item.unitPrice ??
            item.price ??
            item.product?.price ??
            0
        );

        const lineTotal = Number(
            item.subtotal ??
            item.totalPrice ??
            item.lineTotal ??
            unitPrice * quantity
        );
        const imageUrl = resolveOrderImageUrl(item.imageUrl ?? item.image);

        totalQuantity += quantity;

        const row = document.createElement("div");
        row.className = "order-item";

        const main = document.createElement("div");
        main.className = "order-item-main";
        const image = imageUrl ? document.createElement("img") : document.createElement("div");
        if (imageUrl) {
            image.className = "order-item-image";
            image.src = imageUrl;
            image.alt = String(name);
            image.addEventListener("error", () => {
                const fallback = document.createElement("div");
                fallback.className = "order-item-image-fallback";
                fallback.innerHTML = '<span class="material-symbols-outlined">restaurant_menu</span>';
                image.replaceWith(fallback);
            }, { once: true });
        } else {
            image.className = "order-item-image-fallback";
            image.innerHTML = '<span class="material-symbols-outlined">restaurant_menu</span>';
        }
        const info = document.createElement("div");

        const title = document.createElement("h3");
        title.textContent = String(name);

        const detail = document.createElement("p");
        detail.textContent =
            "Số lượng: " + quantity + " · Đơn giá: " + formatMoney(unitPrice);

        info.append(title, detail);
        const note = String(item.note ?? "").trim();
        if (note) {
            const noteElement = document.createElement("p");
            noteElement.className = "order-item-note";
            noteElement.textContent = "Ghi chú: " + note;
            info.appendChild(noteElement);
        }

        const priceBox = document.createElement("div");
        priceBox.className = "order-item-total";
        const priceLabel = document.createElement("span");
        priceLabel.textContent = "Thành tiền";
        const price = document.createElement("strong");
        price.className = "order-item-price";
        price.textContent = formatMoney(lineTotal);
        priceBox.append(priceLabel, price);

        main.append(image, info);
        row.append(main, priceBox);
        container.appendChild(row);
    });

    $("itemCount").textContent = totalQuantity + " phần";
}

function renderOrder(order) {
    currentOrder = order;
    renderCancelAction(order);
    renderReceivedAction(order);
    renderReviewAction(order);
    renderShipperReviewAction(order);
    const cancellationDetail = String(order.cancellationDetail ?? "").trim();
    const cancellationWrapper = $("order-cancellation-detail");
    cancellationWrapper.hidden = getOrderStatus(order) !== "CANCELLED" || !cancellationDetail;
    $("order-cancellation-reason").textContent = cancellationDetail;

    const orderId =
        order.orderCode ??
        order.code ??
        order.orderNumber ??
        order.id ??
        getOrderIdFromUrl();

    $("orderCode").textContent =
        orderId ? "#" + orderId : "Chưa có mã đơn";

    $("orderDate").textContent = formatDate(
        order.createdAt ??
        order.orderDate ??
        order.createdDate
    );
    renderDeliveryEstimate(order);
    const shipperPendingStatuses = new Set(["PENDING", "AWAITING_PAYMENT", "CONFIRMED", "PREPARING"]);
    $("shipperName").textContent = String(order.shipperName || "").trim()
        || (shipperPendingStatuses.has(getOrderStatus(order))
            ? "Đang chờ phân công nhân viên giao hàng"
            : "Chưa có tài xế");
    $("shipperPhone").textContent = String(order.shipperPhone || "").trim() || "—";
    $("restaurantName").textContent = order.restaurantName || "--";

    $("paymentMethod").textContent =
        ({ COD: "Thanh toán khi nhận hàng (COD)", VNPAY: "VNPay" }[order.paymentMethod] || order.paymentMethod) ??
        order.paymentType ??
        "Chưa có dữ liệu";

    $("paymentStatus").textContent = getPaymentLabel(order);

    const total =
        order.totalAmount ??
        order.totalPrice ??
        order.total ??
        order.finalAmount;

    $("orderTotal").textContent = formatMoney(total);
    $("summaryTotal").textContent = formatMoney(total);

    $("subtotal").textContent = formatMoney(
        order.subtotal ?? order.subTotal
    );

    $("shippingFee").textContent = formatMoney(
        order.shippingFee ?? order.deliveryFee
    );

    $("discount").textContent = formatMoney(
        order.discountAmount ?? order.discount
    );

    $("customerName").textContent =
        order.recipientName ??
        order.receiverName ??
        order.customerName ??
        order.fullName ??
        "--";

    $("customerPhone").textContent =
        order.recipientPhone ??
        order.receiverPhone ??
        order.phoneNumber ??
        order.phone ??
        "--";

    $("deliveryAddress").textContent =
        order.deliveryAddress ??
        order.shippingAddress ??
        order.address ??
        "--";

    renderStatus(getOrderStatus(order));

    renderItems(
        order.items ??
        order.orderItems ??
        order.details ??
        []
    );
}

function renderDeliveryEstimate(order) {
    const estimate = order.estimatedDeliveryAt;
    const distance = Number(order.deliveryDistanceKm);
    $("estimatedDeliveryAt").textContent = estimate ? formatDate(estimate) : "Chưa xác định";
    $("deliveryDistance").textContent = Number.isFinite(distance)
        ? `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 3 }).format(distance)} km`
        : "Chưa xác định";

    $("deliveryOverdueAlert").hidden = order.deliveryOverdue !== true;
}

function renderOrderList() {
    const container = $("orderList");
    const orders = filteredOrders();
    const totalPages = Math.ceil(orders.length / ORDER_PAGE_SIZE);
    if (totalPages && orderListPage >= totalPages) orderListPage = totalPages - 1;
    const visibleOrders = orders.slice(orderListPage * ORDER_PAGE_SIZE,
        (orderListPage + 1) * ORDER_PAGE_SIZE);
    container.replaceChildren();
    if (!orders.length) {
        container.innerHTML = `<p class="empty-state">${allOrders.length
            ? "Không có đơn hàng trong khoảng ngày đã chọn."
            : "Bạn chưa có đơn hàng nào."}</p>`;
    }
    visibleOrders.forEach((rawOrder) => {
        const order = mergeOrderEvent(rawOrder, pendingOrderEvents.get(String(rawOrder.id)));
        const button = document.createElement("button");
        button.type = "button";
        button.className = "order-list-item";
        button.dataset.orderId = String(order.id);
        const statusCode = getOrderStatus(order);
        const statusLabel = STATUS_TEXT[statusCode]?.[0] || statusCode;
        button.innerHTML = `<span><strong>#${escapeHtml(order.id)}</strong><small>${escapeHtml(order.restaurantName || "Quán ăn FCA")}</small></span><span><strong>${escapeHtml(statusLabel)}</strong><small>${formatMoney(order.totalAmount)}</small></span>`;
        button.addEventListener("click", () => {
            history.replaceState(null, "", `order-status.html?orderId=${encodeURIComponent(order.id)}`);
            fetchOrder(order.id);
        });
        container.appendChild(button);
    });
    const pagination = $("order-list-pagination");
    pagination.hidden = totalPages <= 1;
    $("order-list-page-label").textContent = totalPages ? `Trang ${orderListPage + 1} / ${totalPages}` : "";
    $("order-list-previous").disabled = orderListPage <= 0;
    $("order-list-next").disabled = orderListPage + 1 >= totalPages;
}

async function loadOrders() {
    const orders = await request("/api/v1/orders");
    const list = Array.isArray(orders) ? orders : [];
    allOrders = list;
    renderOrderList();
    return list;
}

async function fetchOrder(requestedOrderId) {
    if (isLoading) {
        orderRefreshQueued = true;
        return;
    }

    const orderId = requestedOrderId || getOrderIdFromUrl() || currentOrder?.id;

    isLoading = true;

    const refreshBtn = $("refreshBtn");
    const refreshIcon = $("refreshIcon");

    if (refreshBtn) refreshBtn.disabled = true;
    refreshIcon?.classList.add("spin");

    try {
        let order;
        if (orderId) {
            order = await request(`/api/v1/orders/${encodeURIComponent(orderId)}`);
        } else {
            const orders = await loadOrders();
            order = orders[0];
            if (!order) {
                $("orderCode").textContent = "Chưa có đơn hàng";
                $("orderItems").innerHTML = '<p class="empty-state">Bạn chưa có đơn hàng nào.</p>';
                hideNotice();
                return;
            }
        }

        if (!order || typeof order !== "object") {
            throw new Error("Dữ liệu đơn hàng trả về không hợp lệ.");
        }

        try {
            const payment = await request(`/api/v1/payments/${encodeURIComponent(order.id)}/status`);
            order.paymentMethod = payment.paymentMethod;
            order.paymentStatus = payment.paymentStatus;
        } catch (paymentError) {
            order.paymentStatus = order.paymentStatus || "";
        }
        if (getOrderStatus(order) === "COMPLETED") {
            try {
                const reviewStatus = await request(`/api/v1/orders/${encodeURIComponent(order.id)}/review`);
                order.reviewed = reviewStatus.reviewed === true;
                order.reviewStatusKnown = true;
            } catch (reviewError) {
                order.reviewStatusKnown = false;
            }
            try {
                const shipperReviewStatus = await request(
                    `/api/v1/orders/${encodeURIComponent(order.id)}/shipper-review`
                );
                order.shipperReviewed = shipperReviewStatus.reviewed === true;
                order.shipperReviewEligible = shipperReviewStatus.eligible === true;
                order.shipperReviewStatusKnown = true;
            } catch (shipperReviewError) {
                order.shipperReviewStatusKnown = false;
            }
        } else {
            order.reviewed = false;
            order.reviewStatusKnown = true;
            order.shipperReviewed = false;
            order.shipperReviewEligible = false;
            order.shipperReviewStatusKnown = true;
        }
        const queuedEvent = pendingOrderEvents.get(String(order.id));
        if (queuedEvent) {
            order = mergeOrderEvent(order, queuedEvent);
            pendingOrderEvents.delete(String(order.id));
        }
        hideNotice();
        renderOrder(order);

        $("lastUpdated").textContent =
            "Đã đồng bộ với máy chủ lúc " +
            new Intl.DateTimeFormat("vi-VN", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
            }).format(new Date());

    } catch (error) {
        showNotice(
            error.message || "Đã xảy ra lỗi khi tải trạng thái đơn hàng.",
            true
        );
    } finally {
        isLoading = false;
        if (refreshBtn) refreshBtn.disabled = false;
        refreshIcon?.classList.remove("spin");
        if (orderRefreshQueued) {
            orderRefreshQueued = false;
            fetchOrder(requestedOrderId || currentOrder?.id);
        }
    }
}

function initializeOrderRealtime() {
    if (orderRealtimeConnection || !window.FCA_ORDER_REALTIME) return;
    const token = localStorage.getItem("userAccessToken");
    const accountId = window.FCA_ORDER_REALTIME.accountIdFromToken(token || "");
    if (!accountId) return;

    orderRealtimeConnection = window.FCA_ORDER_REALTIME.connect({
        connectionKey: "user-order-status",
        apiOrigin: window.FCA_SHELL?.apiOrigin || "http://localhost:8080",
        getToken: () => localStorage.getItem("userAccessToken"),
        destinations: () => {
            const currentId = window.FCA_ORDER_REALTIME.accountIdFromToken(localStorage.getItem("userAccessToken") || "");
            return currentId ? [`/topic/accounts/${currentId}/orders`] : [];
        },
        onEvent: async event => {
            console.info("[User order realtime] Processing event", {
                type: event?.type,
                orderId: event?.orderId,
                status: event?.status
            });
            if (!event?.orderId) return;
            if (event?.accountId && String(event.accountId) !== accountId) return;
            const eventKey = String(event.orderId);
            pendingOrderEvents.set(eventKey, event);
            window.setTimeout(() => pendingOrderEvents.delete(eventKey), 300000);
            updateOrderListStatus(event);
            try {
                await loadOrders();
            } catch (error) {
                console.error("[User order realtime] Không đồng bộ được danh sách đơn hàng:", error);
            }

            const visibleOrderId = getOrderIdFromUrl() || currentOrder?.id;
            if (visibleOrderId && eventKey === String(visibleOrderId)) {
                if (currentOrder && eventKey === String(currentOrder.id)) {
                    currentOrder = mergeOrderEvent(currentOrder, event);
                    renderOrder(currentOrder);
                }
                await fetchOrder(eventKey);
                pendingOrderEvents.delete(eventKey);
                markRealtimeUpdated();
            }
        },
        onConnected: reconnected => {
            if (reconnected) {
                loadOrders().catch(error => showNotice(error.message, true));
                fetchOrder();
            }
        },
        onAuthError: () => {
            localStorage.removeItem("userAccessToken");
            localStorage.removeItem("userRefreshToken");
            window.location.replace("login.html");
        }
    });
}

document.addEventListener("DOMContentLoaded", () => {
    $("order-list-filter")?.addEventListener("submit", event => {
        event.preventDefault();
        const from = $("order-list-from").value;
        const to = $("order-list-to").value;
        const error = $("order-list-filter-error");
        if (from && to && from > to) {
            error.textContent = "Từ ngày không được lớn hơn Đến ngày.";
            error.hidden = false;
            return;
        }
        error.hidden = true;
        orderListFrom = from;
        orderListTo = to;
        orderListPage = 0;
        renderOrderList();
    });
    $("order-list-reset")?.addEventListener("click", () => {
        $("order-list-from").value = "";
        $("order-list-to").value = "";
        $("order-list-filter-error").hidden = true;
        orderListFrom = "";
        orderListTo = "";
        orderListPage = 0;
        renderOrderList();
    });
    $("order-list-previous")?.addEventListener("click", () => {
        if (orderListPage > 0) {
            orderListPage -= 1;
            renderOrderList();
        }
    });
    $("order-list-next")?.addEventListener("click", () => {
        if ((orderListPage + 1) * ORDER_PAGE_SIZE < filteredOrders().length) {
            orderListPage += 1;
            renderOrderList();
        }
    });
    $("refreshBtn")?.addEventListener("click", () => fetchOrder());
    $("cancel-order-btn")?.addEventListener("click", openCancelConfirmation);
    $("cancel-confirm-keep")?.addEventListener("click", closeCancelConfirmation);
    $("cancel-confirm-submit")?.addEventListener("click", cancelCurrentOrder);
    document.querySelectorAll('input[name="cancel-reason"]').forEach(input => {
        input.addEventListener("change", () => {
            const isOther = input.checked && input.value === "OTHER";
            $("cancel-other-reason").hidden = !isOther;
            if (!isOther) $("cancel-other-reason-input").value = "";
            $("cancel-confirm-error").hidden = true;
            if (isOther) $("cancel-other-reason-input").focus();
        });
    });
    const cancelOverlay = $("cancel-confirm-overlay");
    cancelOverlay?.addEventListener("pointerdown", () => {
        cancelPointerStartedOnOverlay = true;
    });
    cancelOverlay?.addEventListener("pointerup", () => {
        if (cancelPointerStartedOnOverlay) closeCancelConfirmation();
        cancelPointerStartedOnOverlay = false;
    });
    cancelOverlay?.addEventListener("pointercancel", () => {
        cancelPointerStartedOnOverlay = false;
    });
    $("confirm-received-btn")?.addEventListener("click", openReceiveConfirmation);
    $("receive-confirm-submit")?.addEventListener("click", confirmReceivedOrder);
    $("receive-confirm-cancel")?.addEventListener("click", closeReceiveModal);
    $("open-review-btn")?.addEventListener("click", openReviewModal);
    $("order-review-later")?.addEventListener("click", closeReviewModal);
    $("order-review-submit")?.addEventListener("click", submitOrderReview);
    document.querySelectorAll(".order-review-star").forEach((button) => {
        button.addEventListener("click", () => selectReviewRating(button.dataset.rating));
    });
    const reviewOverlay = $("order-review-overlay");
    reviewOverlay?.addEventListener("pointerdown", () => {
        reviewPointerStartedOnOverlay = true;
    });
    reviewOverlay?.addEventListener("pointerup", () => {
        if (reviewPointerStartedOnOverlay) closeReviewModal();
        reviewPointerStartedOnOverlay = false;
    });
    reviewOverlay?.addEventListener("pointercancel", () => {
        reviewPointerStartedOnOverlay = false;
    });
    $("open-shipper-review-btn")?.addEventListener("click", openShipperReviewModal);
    $("shipper-review-later")?.addEventListener("click", closeShipperReviewModal);
    $("shipper-review-submit")?.addEventListener("click", submitShipperReview);
    document.querySelectorAll(".shipper-review-star").forEach((button) => {
        button.addEventListener("click", () => selectShipperReviewRating(button.dataset.rating));
    });
    const shipperReviewOverlay = $("shipper-review-overlay");
    shipperReviewOverlay?.addEventListener("pointerdown", () => {
        shipperReviewPointerStartedOnOverlay = true;
    });
    shipperReviewOverlay?.addEventListener("pointerup", () => {
        if (shipperReviewPointerStartedOnOverlay) closeShipperReviewModal();
        shipperReviewPointerStartedOnOverlay = false;
    });
    shipperReviewOverlay?.addEventListener("pointercancel", () => {
        shipperReviewPointerStartedOnOverlay = false;
    });
    const receiveOverlay = $("receive-confirm-overlay");
    receiveOverlay?.addEventListener("pointerdown", () => {
        receivePointerStartedOnOverlay = true;
    });
    receiveOverlay?.addEventListener("pointerup", () => {
        if (receivePointerStartedOnOverlay) closeReceiveModal();
        receivePointerStartedOnOverlay = false;
    });
    receiveOverlay?.addEventListener("pointercancel", () => {
        receivePointerStartedOnOverlay = false;
    });
    if (getOrderIdFromUrl()) loadOrders().catch((error) => showNotice(error.message, true));
    fetchOrder();
    initializeOrderRealtime();
});
