if ("serviceWorker" in navigator) {
    window.addEventListener(
        "load",
        async function () {
            try {
                const registration =
                    await navigator
                        .serviceWorker
                        .register(
                            "./service-worker.js"
                        );

                console.log(
                    "PWA đã được đăng ký:",
                    registration.scope
                );
            } catch (error) {
                console.error(
                    "Không thể đăng ký PWA:",
                    error.message
                );
            }
        }
    );
}

(() => {
    function setupFuBaoUI() {
        const panels = document.querySelectorAll([
            ".calendar-event-modal-content",
            "#calendarRecurringDialog",
            ".task-modal-content",
            ".poqy-modal",
            ".shift-modal",
            ".reading-form-panel",
            ".edit-vocabulary-dialog",
            ".verb-csv-panel"
        ].join(","));

        panels.forEach((panel) => {
            panel.classList.add("fubao-popup");

            let header = panel.querySelector(":scope > header");

            // Popup sửa từ vựng chưa có phần đầu riêng.
            if (!header && panel.matches(".edit-vocabulary-dialog")) {
                const title = panel.querySelector(":scope > h2");
                const close = panel.querySelector(
                    ":scope > .edit-vocabulary-close"
                );

                if (title && close) {
                    header = document.createElement("header");
                    panel.prepend(header);
                    header.append(title, close);
                }
            }

            header?.classList.add("fubao-popup-header");

            panel.querySelectorAll([
                ".calendar-form-actions",
                ".task-form-actions",
                ".poqy-form-actions",
                ".reading-form-actions",
                ".edit-vocabulary-actions",
                ".schedule-template-form-actions",
                ".daily-override-actions",
                ".recurring-actions"
            ].join(",")).forEach((row) => {
                row.classList.add("fubao-popup-footer");
            });
        });

        // Popup thêm kế hoạch ở trang Lịch tuần.
        const studySave = document.getElementById("saveStudySlotButton");

        if (studySave && !studySave.closest(".fubao-popup-footer")) {
            const footer = document.createElement("div");
            footer.className = "fubao-popup-footer";
            studySave.before(footer);
            footer.append(studySave);
        }

        // Bỏ dòng giới thiệu FUBAO, giữ tên ứng dụng ở trang chủ.
        document.querySelectorAll("p").forEach((label) => {
            if (label.textContent.trim().toUpperCase() === "FUBAO") {
                label.classList.add("fubao-brand-caption");
            }
        });

        // Bỏ bộ nút riêng của trang lịch.
        document.querySelectorAll(".calendar-page-tools").forEach((nav) => {
            nav.remove();
        });

        if (document.getElementById("fubaoPageTools")) return;

        const nav = document.createElement("nav");
        nav.id = "fubaoPageTools";
        nav.setAttribute("aria-label", "Thao tác nhanh");

        function addButton(label, symbol, action) {
            const button = document.createElement("button");
            button.type = "button";
            button.title = label;
            button.setAttribute("aria-label", label);
            button.textContent = symbol;
            button.addEventListener("click", action);
            nav.append(button);
        }

        addButton("Tải lại trang", "↻", () => {
            window.location.reload();
        });

        addButton("Cuộn lên đầu trang", "↑", () => {
            window.scrollTo({
                top: 0,
                behavior: window.matchMedia(
                    "(prefers-reduced-motion: reduce)"
                ).matches ? "auto" : "smooth"
            });
        });

        document.body.append(nav);
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupFuBaoUI, {
            once: true
        });
    } else {
        setupFuBaoUI();
    }
})();