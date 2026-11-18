const VOCABULARY_MODE_KEY =
    "fubao_vocabulary_mode";

const VOCABULARY_SESSION_SIZE_KEY =
    "fubao_vocabulary_session_size";


let vocabularyList = [];

let currentVocabularyIndex = 0;

let isFlashcardFlipped = false;

let repeatedVocabularyIds =
    new Set();

let sessionResults = {
    again: 0,
    learning: 0,
    known: 0
};


const urlParameters =
    new URLSearchParams(
        window.location.search
    );


const vocabularyMode =
    urlParameters.get("mode") ===
        "review"
        ? "review"
        : "new";


const vocabularyTopicId =
    urlParameters.get("topic");


const vocabularySessionSize =
    laySoLuongTuMoiLuot();


localStorage.setItem(
    VOCABULARY_MODE_KEY,
    vocabularyMode
);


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
                "flashcardBackButton"
            );


        if (backButton) {
            backButton.href =
                `vocabulary.html?topic=${encodeURIComponent(
                    vocabularyTopicId
                )}`;
        }


        capNhatTieuDeCheDo();

        try {
            await taiDanhSachTuVung();

            ganSuKienFlashcard();

            if (
                vocabularyList.length === 0
            ) {
                hienThiKhongCoTuCanHoc();

                return;
            }

            hienThiFlashcard();
        } catch (error) {
            hienThiLoiTaiDuLieu(error);
        }
    }
);


/* Số từ mỗi lượt */

function laySoLuongTuMoiLuot() {
    const savedValue =
        Number(
            localStorage.getItem(
                VOCABULARY_SESSION_SIZE_KEY
            )
        );

    const validValues = [
        5,
        10,
        20
    ];

    return validValues.includes(
        savedValue
    )
        ? savedValue
        : 10;
}


/* Tiêu đề theo chế độ */

function capNhatTieuDeCheDo() {
    const title =
        document.getElementById(
            "flashcardModeTitle"
        );

    if (vocabularyMode === "review") {
        title.textContent =
            "Ôn tập";

        document.title =
            "Ôn tập từ vựng | FuBao";

        return;
    }

    title.textContent =
        "Học từ mới";

    document.title =
        "Học từ mới | FuBao";
}


/* Đọc từ vựng */

async function taiDanhSachTuVung() {
    const {
        data,
        error
    } = await supabaseClient.rpc(
        "get_vocabulary_session_by_mode",
        {
            p_limit:
                vocabularySessionSize,

            p_mode:
                vocabularyMode,

            p_topic_id:
                vocabularyTopicId
        }
    );

    if (error) {
        throw error;
    }

    vocabularyList =
        data || [];

    if (vocabularyMode === "review") {
        vocabularyList =
            xaoTronDanhSachTu(
                vocabularyList
            );

        const lastFirstWordId =
            localStorage.getItem(
                "fubao_last_review_first_word"
            );

        if (
            vocabularyList.length > 1 &&
            String(vocabularyList[0].id) ===
            lastFirstWordId
        ) {
            const replacementIndex =
                1 +
                Math.floor(
                    Math.random() *
                    (
                        vocabularyList.length -
                        1
                    )
                );

            [
                vocabularyList[0],
                vocabularyList[
                replacementIndex
                ]
            ] = [
                    vocabularyList[
                    replacementIndex
                    ],
                    vocabularyList[0]
                ];
        }

        if (vocabularyList.length > 0) {
            localStorage.setItem(
                "fubao_last_review_first_word",
                String(
                    vocabularyList[0].id
                )
            );
        }
    }

    currentVocabularyIndex = 0;

    isFlashcardFlipped = false;

    repeatedVocabularyIds =
        new Set();
}

/* Xáo trộn thứ tự từ khi ôn tập */
function xaoTronDanhSachTu(list) {
    const shuffledList = [
        ...list
    ];

    for (
        let index =
            shuffledList.length - 1;
        index > 0;
        index -= 1
    ) {
        const randomIndex =
            Math.floor(
                Math.random() *
                (index + 1)
            );

        [
            shuffledList[index],
            shuffledList[randomIndex]
        ] = [
                shuffledList[randomIndex],
                shuffledList[index]
            ];
    }

    return shuffledList;
}


/* Gắn sự kiện */

function ganSuKienFlashcard() {
    const flashcard =
        document.getElementById(
            "flashcard"
        );

    const speakButton =
        document.getElementById(
            "speakWordButton"
        );

    const answerButtons =
        document.querySelectorAll(
            ".answer-button"
        );

    const restartButton =
        document.getElementById(
            "restartVocabularyButton"
        );


    flashcard.addEventListener(
        "click",
        latFlashcard
    );


    flashcard.addEventListener(
        "keydown",
        function (event) {
            if (
                event.key === "Enter" ||
                event.key === " "
            ) {
                event.preventDefault();

                latFlashcard();
            }
        }
    );


    speakButton.addEventListener(
        "click",
        function (event) {
            event.stopPropagation();

            phatAmTuHienTai();
        }
    );


    answerButtons.forEach(
        function (button) {
            button.addEventListener(
                "click",
                function () {
                    chuyenSangTuTiepTheo(
                        button.dataset.result
                    );
                }
            );
        }
    );


    restartButton.addEventListener(
        "click",
        batDauLai
    );
}


/* Hiển thị flashcard */

function hienThiFlashcard() {
    const vocabulary =
        vocabularyList[
        currentVocabularyIndex
        ];


    document.getElementById(
        "englishWord"
    ).textContent =
        vocabulary.english;


    document.getElementById(
        "ipaText"
    ).textContent =
        vocabulary.ipa ||
        "Chưa có phiên âm";


    document.getElementById(
        "vietnameseMeaning"
    ).textContent =
        vocabulary.vietnamese ||
        "Chưa có nghĩa tiếng Việt";


    document.getElementById(
        "japaneseMeaning"
    ).textContent =
        vocabulary.japanese ||
        "日本語の意味はまだありません";


    const currentNumber =
        currentVocabularyIndex + 1;

    const totalNumber =
        vocabularyList.length;


    document.getElementById(
        "cardCounter"
    ).textContent =
        `${currentNumber} / ${totalNumber}`;


    const progressPercent =
        (
            currentNumber /
            totalNumber
        ) * 100;


    document.getElementById(
        "progressValue"
    ).style.width =
        `${progressPercent}%`;


    datFlashcardVeMatTruoc();
}


/* Lật flashcard */

function latFlashcard() {
    const flashcard =
        document.getElementById(
            "flashcard"
        );

    const answerActions =
        document.getElementById(
            "answerActions"
        );


    isFlashcardFlipped =
        !isFlashcardFlipped;


    flashcard.classList.toggle(
        "is-flipped",
        isFlashcardFlipped
    );


    answerActions.hidden =
        !isFlashcardFlipped;
}


function datFlashcardVeMatTruoc() {
    const flashcard =
        document.getElementById(
            "flashcard"
        );

    const answerActions =
        document.getElementById(
            "answerActions"
        );


    isFlashcardFlipped = false;


    flashcard.classList.remove(
        "is-flipped"
    );


    answerActions.hidden = true;
}


/* Phát âm */

function phatAmTuHienTai() {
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


    const vocabulary =
        vocabularyList[
        currentVocabularyIndex
        ];


    window.speechSynthesis.cancel();


    const utterance =
        new SpeechSynthesisUtterance(
            vocabulary.english
        );


    utterance.lang = "en-US";

    utterance.rate = 0.8;

    utterance.pitch = 1;

    utterance.volume = 1;


    window.speechSynthesis.speak(
        utterance
    );
}


/* Chuyển sang từ tiếp theo */

async function chuyenSangTuTiepTheo(
    result
) {
    datTrangThaiDangLuu(true);

    try {
        const vocabulary =
            vocabularyList[
            currentVocabularyIndex
            ];


        await luuTienDoTuVung(
            vocabulary,
            result
        );


        if (
            Object.prototype.hasOwnProperty.call(
                sessionResults,
                result
            )
        ) {
            sessionResults[result] += 1;
        }


        if (
            result === "again" &&
            !repeatedVocabularyIds.has(
                vocabulary.id
            )
        ) {
            repeatedVocabularyIds.add(
                vocabulary.id
            );

            vocabularyList.push(
                vocabulary
            );
        }


        currentVocabularyIndex += 1;


        if (
            currentVocabularyIndex >=
            vocabularyList.length
        ) {
            hienThiHoanThanh();

            return;
        }


        hienThiFlashcard();
    } catch (error) {
        console.error(
            "Không thể lưu tiến độ:",
            error
        );

        alert(
            "Không thể lưu tiến độ. Hãy kiểm tra mạng rồi thử lại."
        );
    } finally {
        datTrangThaiDangLuu(false);
    }
}


/* Lưu tiến độ */

async function luuTienDoTuVung(
    vocabulary,
    result
) {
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


    const currentProgress =
        await layTienDoTuHienTai(
            vocabulary.id
        );


    const currentLevel =
        currentProgress
            ? currentProgress.review_level
            : 0;


    const reviewSchedule =
        tinhLichOnTiepTheo(
            result,
            currentLevel
        );


    const reviewedAt =
        new Date().toISOString();


    const {
        error
    } = await supabaseClient
        .from("vocabulary_progress")
        .upsert(
            {
                user_id:
                    userData.user.id,

                vocabulary_id:
                    vocabulary.id,

                status:
                    result,

                review_level:
                    reviewSchedule.level,

                last_reviewed_at:
                    reviewedAt,

                next_review_at:
                    reviewSchedule
                        .nextReviewAt,

                updated_at:
                    reviewedAt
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


/* Đọc tiến độ cũ */

async function layTienDoTuHienTai(
    vocabularyId
) {
    const {
        data,
        error
    } = await supabaseClient
        .from("vocabulary_progress")
        .select(`
            status,
            review_level,
            last_reviewed_at,
            next_review_at
        `)
        .eq(
            "vocabulary_id",
            vocabularyId
        )
        .maybeSingle();


    if (error) {
        throw error;
    }


    return data;
}


/* Tính lịch ôn */

function tinhLichOnTiepTheo(
    result,
    currentLevel
) {
    let level =
        Number(currentLevel) || 0;


    /* Chưa nhớ và Hơi nhớ:
       luôn xuất hiện trong Ôn tập */

    if (result === "again") {
        level = 0;
    }

    if (result === "learning") {
        level = Math.min(
            level + 1,
            5
        );
    }


    /* Đã nhớ:
       không xuất hiện trong Ôn tập */

    if (result === "known") {
        level = 5;
    }


    return {
        level: level,

        nextReviewAt:
            result === "known"
                ? null
                : new Date().toISOString()
    };
}


/* Khóa nút khi lưu */

function datTrangThaiDangLuu(
    isSaving
) {
    const buttons =
        document.querySelectorAll(
            ".answer-button"
        );

    buttons.forEach(
        function (button) {
            button.disabled =
                isSaving;
        }
    );
}


/* Hoàn thành */

function hienThiHoanThanh() {
    document.getElementById(
        "restartVocabularyButton"
    ).hidden = false;


    document.getElementById(
        "vocabularyStudyArea"
    ).hidden = true;


    document.getElementById(
        "vocabularyFinished"
    ).hidden = false;


    document.getElementById(
        "againResultCount"
    ).textContent =
        sessionResults.again;


    document.getElementById(
        "learningResultCount"
    ).textContent =
        sessionResults.learning;


    document.getElementById(
        "knownResultCount"
    ).textContent =
        sessionResults.known;
}


/* Lượt tiếp theo */

async function batDauLai() {
    const restartButton =
        document.getElementById(
            "restartVocabularyButton"
        );


    restartButton.disabled = true;

    restartButton.textContent =
        "Đang tải...";


    try {
        sessionResults = {
            again: 0,
            learning: 0,
            known: 0
        };


        await taiDanhSachTuVung();


        if (
            vocabularyList.length === 0
        ) {
            hienThiKhongCoTuCanHoc();

            return;
        }


        document.getElementById(
            "vocabularyFinished"
        ).hidden = true;


        document.getElementById(
            "vocabularyStudyArea"
        ).hidden = false;


        hienThiFlashcard();
    } catch (error) {
        console.error(
            "Không thể tải lượt học mới:",
            error
        );

        alert(
            "Không thể tải lượt học mới. Hãy kiểm tra mạng rồi thử lại."
        );
    } finally {
        restartButton.disabled = false;

        restartButton.textContent =
            "Học lượt tiếp theo";
    }
}


/* Không có từ cần học */

function hienThiKhongCoTuCanHoc() {
    const finishedSection =
        document.getElementById(
            "vocabularyFinished"
        );

    const finishedTitle =
        finishedSection.querySelector(
            "h2"
        );

    const finishedText =
        finishedSection.querySelector(
            "p"
        );

    const restartButton =
        document.getElementById(
            "restartVocabularyButton"
        );


    document.getElementById(
        "vocabularyStudyArea"
    ).hidden = true;


    finishedSection.hidden = false;

    restartButton.hidden = true;


    if (vocabularyMode === "review") {
        finishedTitle.textContent =
            "Chưa có từ cần ôn";

        finishedText.textContent =
            "Những từ đến hạn ôn sẽ xuất hiện tại đây.";
    } else {
        finishedTitle.textContent =
            "Đã học hết từ mới!";

        finishedText.textContent =
            "Hiện tại không còn từ mới trong kho.";
    }
}


/* Lỗi tải dữ liệu */

function hienThiLoiTaiDuLieu(
    error
) {
    console.error(
        "Không thể tải từ vựng:",
        error
    );


    document.getElementById(
        "vocabularyStudyArea"
    ).innerHTML = `
        <section class="vocabulary-preparing">
            <span>!</span>

            <h2>Không thể tải từ vựng</h2>

            <p>
                Hãy kiểm tra kết nối mạng,
                quyền Supabase và thử lại.
            </p>
        </section>
    `;
}

/* =========================
   CHỈNH SỬA TỪ VỰNG
========================= */

function layTuVungHienTai() {
    return vocabularyList[
        currentVocabularyIndex
    ] || null;
}


function moFormSuaTuVung() {
    const vocabulary =
        layTuVungHienTai();

    const modal =
        document.getElementById(
            "editVocabularyModal"
        );

    if (!vocabulary || !modal) {
        return;
    }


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


function dongFormSuaTuVung() {
    const modal =
        document.getElementById(
            "editVocabularyModal"
        );

    if (modal) {
        modal.hidden = true;
    }
}


async function luuTuVungDaSua(event) {
    event.preventDefault();


    const vocabulary =
        layTuVungHienTai();

    const saveButton =
        document.getElementById(
            "saveEditVocabularyButton"
        );

    const messageElement =
        document.getElementById(
            "editVocabularyMessage"
        );


    if (!vocabulary) {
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


        hienThiFlashcard();

        dongFormSuaTuVung();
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


function khoiTaoChinhSuaTuVung() {
    const editButton =
        document.getElementById(
            "editVocabularyButton"
        );

    const closeButton =
        document.getElementById(
            "closeEditVocabularyButton"
        );

    const cancelButton =
        document.getElementById(
            "cancelEditVocabularyButton"
        );

    const form =
        document.getElementById(
            "editVocabularyForm"
        );

    const modal =
        document.getElementById(
            "editVocabularyModal"
        );


    editButton?.addEventListener(
        "click",
        function (event) {
            event.preventDefault();
            event.stopPropagation();

            moFormSuaTuVung();
        }
    );


    closeButton?.addEventListener(
        "click",
        dongFormSuaTuVung
    );


    cancelButton?.addEventListener(
        "click",
        dongFormSuaTuVung
    );


    form?.addEventListener(
        "submit",
        luuTuVungDaSua
    );


    modal?.addEventListener(
        "click",
        function (event) {
            if (event.target === modal) {
                dongFormSuaTuVung();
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
                dongFormSuaTuVung();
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
        khoiTaoChinhSuaTuVung
    );
} else {
    khoiTaoChinhSuaTuVung();
}

/* =========================
   HIỂN THỊ TÊN CHỦ ĐỀ
========================= */

async function hienThiTenChuDeFlashcard() {
    const topicNameElement =
        document.getElementById(
            "flashcardTopicName"
        );

    if (!topicNameElement) {
        return;
    }


    if (!vocabularyTopicId) {
        topicNameElement.textContent =
            "Từ vựng";

        return;
    }


    try {
        const {
            data,
            error
        } = await supabaseClient
            .from(
                "english_vocabulary_topics"
            )
            .select("*")
            .eq(
                "id",
                vocabularyTopicId
            )
            .maybeSingle();


        if (error) {
            throw error;
        }


        const topicName =
            data?.name ||
            data?.title ||
            data?.topic_name ||
            data?.topic_title ||
            "Từ vựng";


        topicNameElement.textContent =
            topicName;
    } catch (error) {
        console.error(
            "Không tải được tên chủ đề:",
            error
        );

        topicNameElement.textContent =
            "Từ vựng";
    }
}


if (
    document.readyState ===
    "loading"
) {
    document.addEventListener(
        "DOMContentLoaded",
        hienThiTenChuDeFlashcard
    );
} else {
    hienThiTenChuDeFlashcard();
}