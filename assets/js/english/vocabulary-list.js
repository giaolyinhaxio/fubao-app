const VOCABULARY_PAGE_SIZE = 20;

let currentVocabularyPage = 1;

let currentSearchText = "";

const allowedStatusFilters = [
    "all",
    "studied",
    "review",
    "favorite",
    "new",
    "again",
    "learning",
    "known"
];

const urlParameters =
    new URLSearchParams(
        window.location.search
    );


const requestedStatusFilter =
    urlParameters.get("status");


const vocabularyTopicId =
    urlParameters.get("topic");


let currentStatusFilter =
    allowedStatusFilters.includes(
        requestedStatusFilter
    )
        ? requestedStatusFilter
        : "all";

let totalVocabularyCount = 0;

let vocabularyDangSua = null;

let phanTuVocabularyDangSua = null;


document.addEventListener(
    "DOMContentLoaded",
    async function () {
        if (!vocabularyTopicId) {
            window.location.replace(
                "vocabulary-topics.html"
            );

            return;
        }


        const backButton =
            document.getElementById(
                "vocabularyListBackButton"
            );


        if (backButton) {
            backButton.href =
                `vocabulary.html?topic=${encodeURIComponent(
                    vocabularyTopicId
                )}`;
        }


        const statusFilter =
            document.getElementById(
                "vocabularyStatusFilter"
            );

        if (statusFilter) {
            statusFilter.value =
                currentStatusFilter;
        }
        const countElement =
            document.getElementById(
                "vocabularyListCount"
            );

        try {
            countElement.textContent =
                "JavaScript đã chạy...";

            ganSuKienDanhSachTu();

            await taiThongTinChuDe();

            await taiDanhSachTrongKho();

        } catch (error) {
            console.error(
                "Lỗi khởi động danh sách:",
                error
            );

            countElement.textContent =
                `Lỗi: ${error.message}`;
        }
    }
);

/* =========================
   THÔNG TIN CHỦ ĐỀ
========================= */

async function taiThongTinChuDe() {
    const {
        data,
        error
    } = await supabaseClient
        .from(
            "english_vocabulary_topics"
        )
        .select(`
            name,
            description,
            emoji
        `)
        .eq(
            "id",
            vocabularyTopicId
        )
        .maybeSingle();


    if (error) {
        throw error;
    }


    if (!data) {
        throw new Error(
            "Không tìm thấy chủ đề từ vựng."
        );
    }


    document.getElementById(
        "vocabularyListTitle"
    ).textContent =
        `Danh sách ${data.name}`;


    document.getElementById(
        "vocabularyListDescription"
    ).textContent =
        data.description ||
        "Xem và tìm kiếm từ trong chủ đề";


    document.title =
        `Danh sách ${data.name} | FuBao`;
}


/* =========================
   GẮN SỰ KIỆN
========================= */

function ganSuKienDanhSachTu() {
    const searchInput =
        document.getElementById(
            "vocabularySearchInput"
        );

    const searchButton =
        document.getElementById(
            "searchVocabularyButton"
        );

    const previousButton =
        document.getElementById(
            "previousVocabularyPage"
        );

    const nextButton =
        document.getElementById(
            "nextVocabularyPage"
        );

    const statusFilter =
        document.getElementById(
            "vocabularyStatusFilter"
        );


    searchButton.addEventListener(
        "click",
        timKiemTuVung
    );


    searchInput.addEventListener(
        "keydown",
        function (event) {
            if (event.key === "Enter") {
                timKiemTuVung();
            }
        }
    );


    previousButton.addEventListener(
        "click",
        async function () {
            if (
                currentVocabularyPage <= 1
            ) {
                return;
            }

            currentVocabularyPage -= 1;

            await taiDanhSachTrongKho();

            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        }
    );


    nextButton.addEventListener(
        "click",
        async function () {
            const totalPages =
                layTongSoTrang();

            if (
                currentVocabularyPage >=
                totalPages
            ) {
                return;
            }

            currentVocabularyPage += 1;

            await taiDanhSachTrongKho();

            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        }
    );

    statusFilter.addEventListener(
        "change",
        async function () {
            currentStatusFilter =
                statusFilter.value;

            currentVocabularyPage = 1;

            await taiDanhSachTrongKho();
        }
    );
}


/* =========================
   TÌM KIẾM
========================= */

async function timKiemTuVung() {
    const searchInput =
        document.getElementById(
            "vocabularySearchInput"
        );

    currentSearchText =
        searchInput.value.trim();

    currentVocabularyPage = 1;

    await taiDanhSachTrongKho();
}


/* =========================
   ĐỌC DỮ LIỆU SUPABASE
========================= */

async function taiDanhSachTrongKho() {
    hienThiDangTai();

    try {
        const startIndex =
            (
                currentVocabularyPage - 1
            ) * VOCABULARY_PAGE_SIZE;


        const {
            data,
            error
        } = await supabaseClient.rpc(
            "get_vocabulary_list",
            {
                p_search:
                    currentSearchText,

                p_status:
                    currentStatusFilter,

                p_limit:
                    VOCABULARY_PAGE_SIZE,

                p_offset:
                    startIndex,

                p_topic_id:
                    vocabularyTopicId
            }
        );


        if (error) {
            throw error;
        }


        const vocabularyList =
            data || [];


        totalVocabularyCount =
            vocabularyList.length > 0
                ? Number(
                    vocabularyList[0]
                        .total_count
                ) || 0
                : 0;


        hienThiDanhSachTu(
            vocabularyList
        );

        capNhatPhanTrang();

        capNhatSoLuongKetQua();
    } catch (error) {
        hienThiLoiDanhSach(error);
    }
}

/* =========================
   HIỂN THỊ DANH SÁCH
========================= */

function hienThiDanhSachTu(
    vocabularyList
) {
    const container =
        document.getElementById(
            "vocabularyListContainer"
        );


    container.replaceChildren();


    if (vocabularyList.length === 0) {
        const emptyNotice =
            document.createElement(
                "article"
            );

        emptyNotice.className =
            "vocabulary-list-empty";

        emptyNotice.textContent =
            "Không tìm thấy từ phù hợp.";

        container.appendChild(
            emptyNotice
        );

        return;
    }


    vocabularyList.forEach(
        function (vocabulary) {
            const card =
                taoTheTuVung(
                    vocabulary
                );

            container.appendChild(
                card
            );
        }
    );
}


function taoTheTuVung(
    vocabulary
) {
    const card =
        document.createElement(
            "article"
        );

    card.className =
        "vocabulary-list-card";


    const heading =
        document.createElement(
            "div"
        );

    heading.className =
        "vocabulary-list-card-heading";


    const wordArea =
        document.createElement(
            "div"
        );


    const english =
        document.createElement(
            "h2"
        );

    english.textContent =
        vocabulary.english;


    const ipa =
        document.createElement(
            "p"
        );

    ipa.className =
        "vocabulary-list-ipa";

    ipa.textContent =
        vocabulary.ipa ||
        "Chưa có phiên âm";


    const statusSelect =
        document.createElement(
            "select"
        );

    statusSelect.className =
        `vocabulary-status-badge vocabulary-status-select status-${vocabulary.learning_status}`;

    statusSelect.setAttribute(
        "aria-label",
        `Đổi trạng thái của ${vocabulary.english}`
    );


    const statusOptions = [
        {
            value: "new",
            label: "Chưa học"
        },
        {
            value: "again",
            label: "Chưa nhớ"
        },
        {
            value: "learning",
            label: "Hơi nhớ"
        },
        {
            value: "known",
            label: "Đã nhớ"
        }
    ];


    statusOptions.forEach(
        function (statusOption) {
            const option =
                document.createElement(
                    "option"
                );

            option.value =
                statusOption.value;

            option.textContent =
                statusOption.label;

            statusSelect.appendChild(
                option
            );
        }
    );


    statusSelect.value =
        vocabulary.learning_status ||
        "new";


    statusSelect.addEventListener(
        "click",
        function (event) {
            event.stopPropagation();
        }
    );


    statusSelect.addEventListener(
        "change",
        async function () {
            const oldStatus =
                vocabulary.learning_status ||
                "new";

            const newStatus =
                statusSelect.value;


            statusSelect.disabled = true;


            try {
                await capNhatTrangThaiTuTrongDanhSach(
                    vocabulary,
                    newStatus
                );


                vocabulary.learning_status =
                    newStatus;


                capNhatGiaoDienTrangThai(
                    statusSelect,
                    newStatus
                );


                if (
                    currentStatusFilter !==
                    "all"
                ) {
                    await taiDanhSachTrongKho();
                }
            } catch (error) {
                console.error(
                    "Không đổi được trạng thái:",
                    error
                );

                statusSelect.value =
                    oldStatus;

                alert(
                    error.message ||
                    "Không đổi được trạng thái."
                );
            } finally {
                statusSelect.disabled =
                    false;
            }
        }
    );


    wordArea.append(
        english,
        ipa,
        statusSelect
    );


    const speakButton =
        document.createElement(
            "button"
        );

    speakButton.type =
        "button";

    speakButton.className =
        "vocabulary-list-speak-button";

    speakButton.textContent =
        "🔊";

    speakButton.setAttribute(
        "aria-label",
        `Phát âm ${vocabulary.english}`
    );

    speakButton.addEventListener(
        "click",
        function () {
            phatAmTu(
                vocabulary.english
            );
        }
    );


    const favoriteButton =
        document.createElement(
            "button"
        );

    favoriteButton.type =
        "button";

    favoriteButton.className =
        "vocabulary-favorite-button";

    favoriteButton.setAttribute(
        "aria-label",
        "Đánh dấu từ yêu thích"
    );


    capNhatNutYeuThich(
        favoriteButton,
        vocabulary
    );


    favoriteButton.addEventListener(
        "click",
        async function () {
            await thayDoiTrangThaiYeuThich(
                vocabulary,
                favoriteButton
            );
        }
    );

    const editButton =
        document.createElement(
            "button"
        );

    editButton.type =
        "button";

    editButton.className =
        "vocabulary-favorite-button vocabulary-list-edit-button";

    editButton.textContent =
        "✎";

    editButton.setAttribute(
        "aria-label",
        `Chỉnh sửa ${vocabulary.english}`
    );


    const cardActions =
        document.createElement(
            "div"
        );

    cardActions.className =
        "vocabulary-list-card-actions";

    cardActions.append(
        editButton,
        favoriteButton,
        speakButton
    );


    heading.append(
        wordArea,
        cardActions
    );


    const meanings =
        document.createElement(
            "div"
        );

    meanings.className =
        "vocabulary-list-meanings";


    const vietnamese =
        document.createElement(
            "p"
        );

    vietnamese.textContent =
        vocabulary.vietnamese ||
        "Chưa có nghĩa tiếng Việt";


    const japanese =
        document.createElement(
            "p"
        );

    japanese.textContent =
        vocabulary.japanese ||
        "日本語の意味はまだありません";


    meanings.append(
        vietnamese,
        japanese
    );

    editButton.addEventListener(
        "click",
        function () {
            moFormSuaTuTrongDanhSach(
                vocabulary,
                {
                    english,
                    vietnamese,
                    japanese,
                    speakButton,
                    editButton
                }
            );
        }
    );

    card.append(
        heading,
        meanings
    );


    return card;
}

/* =========================
   ĐỔI TRẠNG THÁI TỪ VỰNG
========================= */

function capNhatGiaoDienTrangThai(
    select,
    status
) {
    select.value =
        status;

    select.className =
        `vocabulary-status-badge vocabulary-status-select status-${status}`;
}


async function capNhatTrangThaiTuTrongDanhSach(
    vocabulary,
    newStatus
) {
    const allowedStatuses = [
        "new",
        "again",
        "learning",
        "known"
    ];


    if (
        !allowedStatuses.includes(
            newStatus
        )
    ) {
        throw new Error(
            "Trạng thái không hợp lệ."
        );
    }


    const {
        data: userData,
        error: userError
    } = await supabaseClient
        .auth
        .getUser();


    if (
        userError ||
        !userData.user
    ) {
        throw new Error(
            "Không xác định được tài khoản."
        );
    }


    const {
        data: currentProgress,
        error: progressError
    } = await supabaseClient
        .from(
            "vocabulary_progress"
        )
        .select(`
            review_level
        `)
        .eq(
            "user_id",
            userData.user.id
        )
        .eq(
            "vocabulary_id",
            vocabulary.id
        )
        .maybeSingle();


    if (progressError) {
        throw progressError;
    }


    const now =
        new Date().toISOString();

    const currentLevel =
        Number(
            currentProgress?.review_level
        ) || 0;


    let reviewLevel = 0;
    let lastReviewedAt = null;
    let nextReviewAt = null;


    if (newStatus === "again") {
        reviewLevel = 0;
        lastReviewedAt = now;
        nextReviewAt = now;
    }


    if (newStatus === "learning") {
        reviewLevel =
            Math.min(
                currentLevel + 1,
                5
            );

        lastReviewedAt = now;
        nextReviewAt = now;
    }


    if (newStatus === "known") {
        reviewLevel = 5;
        lastReviewedAt = now;
        nextReviewAt = null;
    }


    const {
        error
    } = await supabaseClient
        .from(
            "vocabulary_progress"
        )
        .upsert(
            {
                user_id:
                    userData.user.id,

                vocabulary_id:
                    vocabulary.id,

                status:
                    newStatus,

                review_level:
                    reviewLevel,

                last_reviewed_at:
                    lastReviewedAt,

                next_review_at:
                    nextReviewAt,

                updated_at:
                    now
            },
            {
                onConflict:
                    "user_id,vocabulary_id"
            }
        );


    if (error) {
        throw error;
    }
}

function layTenTrangThai(
    status
) {
    const statusNames = {
        new: "Chưa học",
        again: "Chưa nhớ",
        learning: "Hơi nhớ",
        known: "Đã nhớ"
    };

    return statusNames[status] ||
        "Chưa học";
}

function capNhatNutYeuThich(
    button,
    vocabulary
) {
    const isFavorite =
        Boolean(
            vocabulary.is_favorite
        );

    button.textContent =
        isFavorite
            ? "★"
            : "☆";

    button.classList.toggle(
        "is-favorite",
        isFavorite
    );

    button.setAttribute(
        "aria-pressed",
        String(isFavorite)
    );
}


async function thayDoiTrangThaiYeuThich(
    vocabulary,
    button
) {
    button.disabled = true;

    try {
        const {
            data: userData,
            error: userError
        } = await supabaseClient
            .auth
            .getUser();


        if (
            userError ||
            !userData.user
        ) {
            throw new Error(
                "Không xác định được tài khoản."
            );
        }


        if (vocabulary.is_favorite) {
            const {
                error
            } = await supabaseClient
                .from(
                    "vocabulary_favorites"
                )
                .delete()
                .eq(
                    "user_id",
                    userData.user.id
                )
                .eq(
                    "vocabulary_id",
                    vocabulary.id
                );


            if (error) {
                throw error;
            }


            vocabulary.is_favorite =
                false;
        } else {
            const {
                error
            } = await supabaseClient
                .from(
                    "vocabulary_favorites"
                )
                .insert({
                    user_id:
                        userData.user.id,

                    vocabulary_id:
                        vocabulary.id
                });


            if (error) {
                throw error;
            }


            vocabulary.is_favorite =
                true;
        }


        capNhatNutYeuThich(
            button,
            vocabulary
        );


        if (
            currentStatusFilter ===
            "favorite" &&
            !vocabulary.is_favorite
        ) {
            await taiDanhSachTrongKho();
        }
    } catch (error) {
        console.error(
            "Không thể lưu từ yêu thích:",
            error
        );

        alert(
            "Không thể cập nhật từ yêu thích. Hãy thử lại."
        );
    } finally {
        button.disabled = false;
    }
}

/* =========================
   PHÁT ÂM
========================= */

function phatAmTu(
    englishWord
) {
    if (
        !(
            "speechSynthesis"
            in window
        )
    ) {
        alert(
            "Thiết bị này chưa hỗ trợ phát âm."
        );

        return;
    }


    window.speechSynthesis.cancel();


    const utterance =
        new SpeechSynthesisUtterance(
            englishWord
        );

    utterance.lang = "en-US";

    utterance.rate = 0.8;

    window.speechSynthesis.speak(
        utterance
    );
}


/* =========================
   PHÂN TRANG
========================= */

function layTongSoTrang() {
    return Math.max(
        1,
        Math.ceil(
            totalVocabularyCount /
            VOCABULARY_PAGE_SIZE
        )
    );
}


function capNhatPhanTrang() {
    const totalPages =
        layTongSoTrang();

    document.getElementById(
        "vocabularyPageNumber"
    ).textContent =
        `Trang ${currentVocabularyPage} / ${totalPages}`;


    document.getElementById(
        "previousVocabularyPage"
    ).disabled =
        currentVocabularyPage <= 1;


    document.getElementById(
        "nextVocabularyPage"
    ).disabled =
        currentVocabularyPage >=
        totalPages;
}


function capNhatSoLuongKetQua() {
    const countElement =
        document.getElementById(
            "vocabularyListCount"
        );


    if (currentSearchText) {
        countElement.textContent =
            `${totalVocabularyCount} kết quả cho “${currentSearchText}”`;

        return;
    }


    countElement.textContent =
        `${totalVocabularyCount} từ trong kho`;
}


/* =========================
   TRẠNG THÁI TRANG
========================= */

function hienThiDangTai() {
    const container =
        document.getElementById(
            "vocabularyListContainer"
        );

    container.innerHTML = `
        <article class="vocabulary-list-loading">
            Đang tải danh sách từ...
        </article>
    `;
}


function hienThiLoiDanhSach(
    error
) {
    console.error(
        "Không thể tải danh sách từ:",
        error
    );


    document.getElementById(
        "vocabularyListContainer"
    ).innerHTML = `
        <article class="vocabulary-list-empty">
            Không thể tải danh sách từ.
            Hãy kiểm tra mạng rồi thử lại.
        </article>
    `;


    document.getElementById(
        "vocabularyListCount"
    ).textContent =
        "Không thể tải dữ liệu";
}

/* =========================
   CHỈNH SỬA TỪ TRONG DANH SÁCH
========================= */

function moFormSuaTuTrongDanhSach(
    vocabulary,
    elements
) {
    const modal =
        document.getElementById(
            "editVocabularyModal"
        );

    if (!modal || !vocabulary) {
        return;
    }


    vocabularyDangSua =
        vocabulary;

    phanTuVocabularyDangSua =
        elements;


    document.getElementById(
        "editEnglishInput"
    ).value =
        vocabulary.english || "";


    document.getElementById(
        "editVietnameseInput"
    ).value =
        vocabulary.vietnamese || "";


    document.getElementById(
        "editJapaneseInput"
    ).value =
        vocabulary.japanese || "";


    document.getElementById(
        "editVocabularyMessage"
    ).textContent = "";


    modal.hidden = false;


    setTimeout(
        function () {
            document.getElementById(
                "editEnglishInput"
            ).focus();
        },
        0
    );
}


function dongFormSuaTuTrongDanhSach() {
    const modal =
        document.getElementById(
            "editVocabularyModal"
        );

    if (modal) {
        modal.hidden = true;
    }

    vocabularyDangSua = null;
    phanTuVocabularyDangSua = null;
}


async function luuTuTrongDanhSach(
    event
) {
    event.preventDefault();


    const vocabulary =
        vocabularyDangSua;

    const elements =
        phanTuVocabularyDangSua;

    const saveButton =
        document.getElementById(
            "saveEditVocabularyButton"
        );

    const messageElement =
        document.getElementById(
            "editVocabularyMessage"
        );


    if (!vocabulary || !elements) {
        return;
    }


    const english =
        document.getElementById(
            "editEnglishInput"
        ).value.trim();

    const vietnamese =
        document.getElementById(
            "editVietnameseInput"
        ).value.trim();

    const japanese =
        document.getElementById(
            "editJapaneseInput"
        ).value.trim();


    if (!english) {
        messageElement.textContent =
            "Từ tiếng Anh không được để trống.";

        return;
    }


    saveButton.disabled = true;
    saveButton.textContent =
        "Đang lưu…";

    messageElement.textContent = "";


    try {
        const {
            data,
            error
        } = await supabaseClient
            .from(
                "english_vocabulary"
            )
            .update({
                english,
                vietnamese,
                japanese
            })
            .eq(
                "id",
                vocabulary.id
            )
            .select("id")
            .maybeSingle();


        if (error) {
            throw error;
        }


        if (!data) {
            throw new Error(
                "Không có quyền cập nhật từ này."
            );
        }


        vocabulary.english =
            english;

        vocabulary.vietnamese =
            vietnamese;

        vocabulary.japanese =
            japanese;


        elements.english.textContent =
            english;

        elements.vietnamese.textContent =
            vietnamese ||
            "Chưa có nghĩa tiếng Việt";

        elements.japanese.textContent =
            japanese ||
            "日本語の意味はまだありません";


        elements.speakButton.setAttribute(
            "aria-label",
            `Phát âm ${english}`
        );

        elements.editButton.setAttribute(
            "aria-label",
            `Chỉnh sửa ${english}`
        );


        dongFormSuaTuTrongDanhSach();
    } catch (error) {
        console.error(
            "Không lưu được từ vựng:",
            error
        );

        messageElement.textContent =
            error.message ||
            "Không lưu được thay đổi.";
    } finally {
        saveButton.disabled = false;
        saveButton.textContent =
            "Lưu thay đổi";
    }
}


function khoiTaoSuaTuTrongDanhSach() {
    const modal =
        document.getElementById(
            "editVocabularyModal"
        );

    const form =
        document.getElementById(
            "editVocabularyForm"
        );

    const closeButton =
        document.getElementById(
            "closeEditVocabularyButton"
        );

    const cancelButton =
        document.getElementById(
            "cancelEditVocabularyButton"
        );


    form?.addEventListener(
        "submit",
        luuTuTrongDanhSach
    );


    closeButton?.addEventListener(
        "click",
        dongFormSuaTuTrongDanhSach
    );


    cancelButton?.addEventListener(
        "click",
        dongFormSuaTuTrongDanhSach
    );


    modal?.addEventListener(
        "click",
        function (event) {
            if (event.target === modal) {
                dongFormSuaTuTrongDanhSach();
            }
        }
    );


    document.addEventListener(
        "keydown",
        function (event) {
            if (
                event.key === "Escape" &&
                modal &&
                !modal.hidden
            ) {
                dongFormSuaTuTrongDanhSach();
            }
        }
    );
}


if (
    document.readyState ===
    "loading"
) {
    document.addEventListener(
        "DOMContentLoaded",
        khoiTaoSuaTuTrongDanhSach
    );
} else {
    khoiTaoSuaTuTrongDanhSach();
}