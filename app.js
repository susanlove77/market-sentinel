const API_URL =
    "https://api.upbit.com/v1/ticker?markets=KRW-BTC";

const CACHE_KEY = "market-sentinel:last-good";

const $ = (id) => document.getElementById(id);

let records = [];
let lastGood = null;

const won = (value) =>
    "₩" + Number(value).toLocaleString("ko-KR");

const formatTime = (value) =>
    new Date(value).toLocaleString("ko-KR", {
        timeZone: "Asia/Seoul",
        hour12: false
    });

function validRecord(record) {
    return record &&
        record.market === "KRW-BTC" &&
        record.unit === "KRW" &&
        Number.isFinite(record.value) &&
        record.value > 0 &&
        Number.isFinite(Date.parse(record.retrieved_at)) &&
        Number.isFinite(Date.parse(record.source_time));
}

// 페이지 메뉴 전환
document.querySelectorAll(".nav-button").forEach((button) => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".nav-button").forEach((item) => {
            item.classList.toggle("active", item === button);
        });

        document.querySelectorAll(".view").forEach((view) => {
            view.hidden = view.id !== button.dataset.page;
        });

        const titles = {
            overview: "Market Data Monitoring",
            diagnostics: "Diagnostics",
            audit: "Audit & Verification"
        };

        $("page-title").textContent = titles[button.dataset.page];

        if (button.dataset.page === "overview") {
            drawChart();
        }
    });
});

// 상태 변경
function setStatus(status, message) {
    $("status").className = "status " + status.toLowerCase();
    $("status").textContent = status;
    $("system-message").textContent = message;
}

// 가격 및 출처 정보 표시
function renderPrice(record) {
    if (!validRecord(record)) return;

    $("current-price").textContent = won(record.value);

    $("response-time").textContent =
        record.response_ms + " ms";

    $("source-time").textContent =
        formatTime(record.source_time);

    $("retrieved-time").textContent =
        formatTime(record.retrieved_at);

    $("last-success").textContent =
        new Date(record.retrieved_at).toLocaleTimeString("ko-KR", {
            timeZone: "Asia/Seoul",
            hour12: false
        }) + " KST";

    updateAge();
}

// 마지막 정상 조회 이후 경과 시간
function updateAge() {
    if (!lastGood) return;

    const age = Math.max(
        0,
        Math.floor(
            (Date.now() - new Date(lastGood.retrieved_at)) / 1000
        )
    );

    $("data-age").textContent =
        age < 60
            ? age + "초"
            : Math.floor(age / 60) + "분";
}

// 오류 유형 구분
function requestError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
}

// 오류별 다음 조치
const errorActions = {
    timeout: "응답 지연: 잠시 후 다시 시도하세요.",
    access_denied: "접근 거부: 외부 API 접근 권한을 확인하세요.",
    rate_limit: "호출 제한: 제한 시간이 지난 후 재시도하세요.",
    offline: "오프라인: 네트워크 연결 상태를 확인하세요.",
    schema_error: "스키마 오류: API 응답 형식을 확인하세요.",
    http_error: "HTTP 오류: 외부 서비스 상태를 확인하세요."
};

// HTTP 상태 및 JSON 형식에 따른 오류 분류
async function validateTickerResponse(response) {
    if (response.status === 401 || response.status === 403) {
        throw requestError("access_denied", "API 접근 거부");
    }

    if (response.status === 429) {
        throw requestError("rate_limit", "API 호출 제한");
    }

    if (!response.ok) {
        throw requestError("http_error", "HTTP 오류: " + response.status);
    }

    let payload;

    try {
        payload = await response.json();
    } catch (error) {
        if (error.name === "AbortError") throw error;
        throw requestError("schema_error", "JSON 파싱 실패");
    }

    if (!Array.isArray(payload) || !payload.length) {
        throw requestError("schema_error", "응답 구조 불일치");
    }

    const ticker = payload[0];

    if (
        !ticker ||
        typeof ticker !== "object" ||
        ticker.market !== "KRW-BTC" ||
        !Number.isFinite(ticker.trade_price) ||
        ticker.trade_price <= 0 ||
        !Number.isFinite(ticker.trade_timestamp) ||
        !Number.isFinite(new Date(ticker.trade_timestamp).getTime())
    ) {
        throw requestError("schema_error", "필수 데이터 형식 불일치");
    }

    return ticker;
}

// 실제 API 조회
async function refreshData() {
    const button = $("refresh-button");

    if (button.disabled) return;

    button.disabled = true;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    const start = performance.now();

    setStatus("LOADING", "외부 데이터를 조회하고 있습니다.");

    try {
        const response = await fetch(API_URL, {
            signal: controller.signal,
            cache: "no-store"
        });

        const ticker = await validateTickerResponse(response);

        const record = {
            market: "KRW-BTC",
            value: ticker.trade_price,
            unit: "KRW",
            source: "Upbit Public API",
            source_url: API_URL,
            source_time: new Date(ticker.trade_timestamp).toISOString(),
            retrieved_at: new Date().toISOString(),
            timezone: "Asia/Seoul",
            response_ms: Math.round(performance.now() - start),
            data_type: "real"
        };

        lastGood = record;

        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(record));
        } catch (error) {
            console.warn("브라우저 캐시 저장 실패", error);
        }

        renderPrice(record);

        $("price-note").textContent = "최근 체결 가격";
        $("schema-status").textContent = "PASS";
        $("schema-status").className = "fresh";

        setStatus("FRESH", "정상적으로 데이터를 수신했습니다.");

    } catch (error) {
        const code = error.name === "AbortError"
            ? "TIMEOUT"
            : String(error.code || (navigator.onLine ? "NETWORK_ERROR" : "OFFLINE")).toUpperCase();

        $("schema-status").textContent =
            code === "SCHEMA_ERROR" ? "FAIL" : "미검증";

        $("schema-status").className =
            code === "SCHEMA_ERROR" ? "error" : "";

        const action = errorActions[code.toLowerCase()] || error.message;
        const message = code === "HTTP_ERROR"
            ? `${code}: ${error.message} — ${action}`
            : `${code}: ${action}`;

        if (lastGood) {
            renderPrice(lastGood);
            $("price-note").textContent = "마지막 정상값 · 오래된 데이터";

            setStatus("STALE", message + " — 마지막 정상값을 유지합니다.");
        } else {
            setStatus("ERROR", message + " — 저장된 정상값이 없습니다.");
        }

    } finally {
        clearTimeout(timeout);

        // 연속 요청 방지
        setTimeout(() => {
            button.disabled = false;
        }, 10000);
    }
}

// 저장된 실제 일별 기록 불러오기
async function loadRecords() {
    try {
        const response = await fetch("./data/daily-records.json", {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("일별 기록 파일 조회 실패");
        }

        const data = await response.json();

        if (
            !Array.isArray(data) ||
            !data.every((record) =>
                validRecord(record) &&
                record.data_type === "real" &&
                typeof record.date === "string"
            )
        ) {
            throw new Error("일별 기록 형식 오류");
        }

        records = data.sort((a, b) => a.date.localeCompare(b.date));

    } catch (error) {
        records = [];
        $("history-note").textContent =
            "실제 일별 기록을 불러오지 못했습니다: " + error.message;
    }

    renderRecords();
    drawChart();
}

// 일별 기록 표시
function renderRecords() {
    const table = $("record-table");

    table.replaceChildren();

    $("record-count").textContent = records.length + " / 2건";

    records.forEach((record, index) => {
        const row = document.createElement("tr");

        const change = index === 0
            ? "—"
            : won(record.value - records[index - 1].value);

        [
            record.date,
            won(record.value),
            change,
            record.source,
            formatTime(record.retrieved_at)
        ].forEach((value) => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });

        table.appendChild(row);
    });

    const changeText = $("price-change");

    if (records.length >= 2) {
        const first = records[records.length - 2];
        const second = records[records.length - 1];

        const change = second.value - first.value;
        const percent = change / first.value * 100;

        changeText.textContent =
            `${change > 0 ? "+" : ""}${won(change)} ` +
            `(${percent.toFixed(2)}%) · 일별 저장값 비교`;

        changeText.className =
            change >= 0 ? "positive" : "negative";

    } else {
        changeText.textContent = "전일 비교 기록 없음";
        changeText.className = "";
    }
}

// 일별 가격 꺾은선 그래프
function drawChart() {
    const canvas = $("price-chart");

    if (!canvas.clientWidth) return;

    const context = canvas.getContext("2d");
    const width = canvas.clientWidth;
    const height = 230;
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;

    context.scale(ratio, ratio);
    context.clearRect(0, 0, width, height);

    if (!records.length) {
        context.fillStyle = "#94a3b8";
        context.textAlign = "center";
        context.fillText("아직 기록이 없습니다.", width / 2, height / 2);
        return;
    }

    const values = records.map((record) => record.value);

    const padding = 45;
    const min = Math.min(...values) * 0.99;
    const max = Math.max(...values) * 1.01;

    const points = records.map((record, index) => ({
        x: records.length === 1
            ? width / 2
            : padding + index * ((width - padding * 2) / (records.length - 1)),
        y: padding +
            (max - record.value) / (max - min) * (height - padding * 2),
        record
    }));

    context.strokeStyle = "#29394e";

    for (let i = 0; i < 5; i++) {
        const y = padding + i * (height - padding * 2) / 4;

        context.beginPath();
        context.moveTo(padding, y);
        context.lineTo(width - padding, y);
        context.stroke();
    }

    if (points.length > 1) {
        context.beginPath();
        context.strokeStyle = "#2dd4bf";
        context.lineWidth = 3;

        points.forEach((point, index) => {
            if (index === 0) context.moveTo(point.x, point.y);
            else context.lineTo(point.x, point.y);
        });

        context.stroke();
    }

    points.forEach((point) => {
        context.fillStyle = "#2dd4bf";
        context.beginPath();
        context.arc(point.x, point.y, 5, 0, Math.PI * 2);
        context.fill();

        context.font = "12px Arial";
        context.textAlign = "center";
        context.fillStyle = "#f1f5f9";
        context.fillText(won(point.record.value), point.x, point.y - 14);

        context.fillStyle = "#94a3b8";
        context.fillText(point.record.date, point.x, height - 12);
    });

    $("chart-note").textContent = records.length === 1
        ? "첫째 날 기록 확보 · 두 번째 기록 대기 중"
        : "실제 일별 기록 기준";
}

// 초기 실행
async function initialize() {
    await loadRecords();

    try {
        const cache = JSON.parse(localStorage.getItem(CACHE_KEY));

        if (validRecord(cache)) {
            lastGood = cache;
        }
    } catch (error) {
        console.warn("캐시 조회 실패", error);
    }

    const newestRecord = records[records.length - 1];

    if (
        validRecord(newestRecord) &&
        (
            !lastGood ||
            Date.parse(newestRecord.retrieved_at) >
            Date.parse(lastGood.retrieved_at)
        )
    ) {
        lastGood = newestRecord;
    }

    if (lastGood) {
        renderPrice(lastGood);
    }

    refreshData();
}

$("refresh-button").addEventListener("click", refreshData);

window.addEventListener("resize", drawChart);

setInterval(updateAge, 1000);

initialize();

/* ======================================
   Diagnostics - 개발용 합성 응답 테스트
   실제 API 및 실제 저장 데이터와 분리
====================================== */

function newDiagnosticState() {
    return {
        status: "IDLE",
        errorCode: "none",
        lastGood: null,
        records: new Map(),
        logs: [],
        message: "정상 응답을 먼저 재생하세요."
    };
}

let diagnostic = newDiagnosticState();
let diagnosticBusy = false;

// 자체 합성 시계: 실제 조회 날짜가 아님
const mockCases = {
    d1a: {
        date: "2099-01-01T09:00:00+09:00",
        price: 100000000
    },
    d1b: {
        date: "2099-01-01T10:00:00+09:00",
        price: 101000000
    },
    recover: {
        date: "2099-01-02T09:00:00+09:00",
        price: 103000000
    }
};

// 합성 정상 HTTP 응답 생성
function makeMockResponse(mock) {
    return new Response(JSON.stringify([
        {
            market: "KRW-BTC",
            trade_price: mock.price,
            trade_timestamp: new Date(mock.date).getTime()
        }
    ]), {
        status: 200,
        headers: {
            "Content-Type": "application/json"
        }
    });
}

// 개발용 테스트 어댑터
async function mockAdapter(testCase) {
    if (mockCases[testCase]) {
        return makeMockResponse(mockCases[testCase]);
    }

    switch (testCase) {
        case "timeout":
            return new Promise((resolve) => {
                setTimeout(() => {
                    resolve(makeMockResponse(mockCases.d1b));
                }, 1200);
            });

        case "denied":
            return new Response(null, { status: 403 });

        case "rate":
            return new Response(null, { status: 429 });

        case "offline":
            throw requestError(
                "offline",
                "합성 네트워크 연결 실패"
            );

        case "schema":
            return new Response(JSON.stringify({
                unexpected_field: "invalid"
            }), {
                status: 200,
                headers: {
                    "Content-Type": "application/json"
                }
            });

        default:
            throw requestError("unknown", "알 수 없는 테스트");
    }
}

// 합성 응답 시간 제한
async function mockWithTimeout(testCase) {
    let timer;

    try {
        return await Promise.race([
            mockAdapter(testCase),
            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    reject(requestError(
                        "timeout",
                        "합성 응답 시간 초과"
                    ));
                }, 500);
            })
        ]);
    } finally {
        clearTimeout(timer);
    }
}

// KST 날짜 고유키 생성
function getMockDateKey(time) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date(time));

    const values = Object.fromEntries(
        parts.map((part) => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day}`;
}

// 합성 테스트 실행
async function runDiagnostic(testCase) {
    if (diagnosticBusy) return;

    if (testCase === "reset") {
        diagnostic = newDiagnosticState();
        renderDiagnostic();
        return;
    }

    diagnosticBusy = true;

    document.querySelectorAll("[data-case]").forEach((button) => {
        button.disabled = true;
    });

    try {
        const response = await mockWithTimeout(testCase);
        const ticker = await validateTickerResponse(response);

        const mockTime = mockCases[testCase].date;
        const dateKey = getMockDateKey(mockTime);

        const record = {
            date: dateKey,
            value: ticker.trade_price,
            unit: "KRW",
            source_time: new Date(
                ticker.trade_timestamp
            ).toISOString(),
            retrieved_at: mockTime,
            data_type: "synthetic"
        };

        diagnostic.lastGood = record;

        // 같은 날짜는 갱신, 다음 날짜는 새 기록
        diagnostic.records.set(dateKey, record);

        diagnostic.status = "FRESH";
        diagnostic.errorCode = "none";
        diagnostic.message = "정상 응답 수신 및 저장 성공";

    } catch (error) {
        diagnostic.errorCode = error.code || "unknown";

        diagnostic.status = diagnostic.lastGood
            ? "STALE"
            : "ERROR";

        const action = errorActions[diagnostic.errorCode] || error.message;

        diagnostic.message = diagnostic.lastGood
            ? action + " 마지막 정상값을 유지합니다."
            : action + " 저장된 정상값이 없습니다.";

    } finally {
        diagnostic.logs.unshift({
            testCase,
            status: diagnostic.status,
            code: diagnostic.errorCode,
            count: diagnostic.records.size
        });

        diagnosticBusy = false;
        renderDiagnostic();
    }
}

// 장애 테스트 화면 갱신
function renderDiagnostic() {
    const status = $("diag-status");

    status.textContent = diagnostic.status;
    status.className = diagnostic.status.toLowerCase();

    $("diag-last-price").textContent = diagnostic.lastGood
        ? won(diagnostic.lastGood.value)
        : "—";

    $("diag-last-time").textContent = diagnostic.lastGood
        ? formatTime(diagnostic.lastGood.retrieved_at)
        : "—";

    $("diag-error").textContent = diagnostic.errorCode;

    $("diag-count").textContent =
        diagnostic.records.size + "건";

    $("diag-message").textContent = diagnostic.message;

    const table = $("diag-records");
    table.replaceChildren();

    const rows = [...diagnostic.records.values()]
        .sort((a, b) => a.date.localeCompare(b.date));

    rows.forEach((record) => {
        const row = document.createElement("tr");

        [
            record.date,
            won(record.value),
            record.unit
        ].forEach((value) => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });

        table.appendChild(row);
    });

    const logs = $("diag-log");
    logs.replaceChildren();

    diagnostic.logs.slice(0, 20).forEach((entry) => {
        const item = document.createElement("li");

        item.textContent =
            `${entry.testCase} | ${entry.status} | ` +
            `error_code: ${entry.code} | 기록 ${entry.count}건`;

        logs.appendChild(item);
    });

    document.querySelectorAll("[data-case]").forEach((button) => {
        button.disabled = diagnosticBusy;

        if (button.dataset.case === "recover") {
            button.disabled =
                diagnosticBusy || diagnostic.errorCode === "none";

            button.textContent =
                diagnostic.errorCode === "none"
                    ? "복구할 장애 없음"
                    : "재시도 및 복구 (DEV-RECOVER-D2)";
        }
    });
}

// 장애 테스트 버튼 연결
document.querySelectorAll("[data-case]").forEach((button) => {
    button.addEventListener("click", () => {
        runDiagnostic(button.dataset.case);
    });
});

renderDiagnostic();

/* ======================================
   Audit - 실제 데이터 무결성 검증
====================================== */

let auditBusy = false;

// 검증 상태 표시
function showAuditStatus(id, result) {
    const element = $(id);

    element.textContent = result;

    element.className =
        result === "PASS" ? "fresh" :
        result === "FAIL" ? "error" :
        "stale";
}

// KST 날짜 생성
function auditDateKey(time) {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Seoul",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date(time));

    const values = Object.fromEntries(
        parts.map(part => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day}`;
}

// 원본, 저장값, 화면값 비교
async function auditRecord(record) {
    let rawPrice = null;
    let rawText = "";
    const errors = [];

    const screenRow = [...$("record-table").rows].find(
        row => row.cells[0]?.textContent === record.date
    );

    const screenPrice =
        screenRow?.cells[1]?.textContent || "표시값 없음";

    try {
        const expectedPath = `data/raw/${record.date}.json`;

        if (
            !/^\d{4}-\d{2}-\d{2}$/.test(record.date) ||
            record.raw_file !== expectedPath
        ) {
            throw new Error("원본 파일 경로 불일치");
        }

        const response = await fetch("./" + expectedPath, {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("원본 파일 조회 실패");
        }

        rawText = await response.text();

        const raw = JSON.parse(rawText);

        if (!Array.isArray(raw) || !raw.length) {
            throw new Error("원본 형식 오류");
        }

        const ticker = raw[0];
        rawPrice = ticker.trade_price;

        if (rawPrice !== record.value) {
            errors.push("원본 가격과 저장값 불일치");
        }

        if (ticker.trade_timestamp !== record.source_timestamp) {
            errors.push("원본 타임스탬프 불일치");
        }

        if (Date.parse(record.source_time) !== ticker.trade_timestamp) {
            errors.push("출처 시각 불일치");
        }

        if (
            ticker.market !== record.market ||
            record.market !== "KRW-BTC"
        ) {
            errors.push("거래 종목 불일치");
        }

        if (
            record.source_url !== API_URL ||
            record.source !== "Upbit Public API"
        ) {
            errors.push("출처 정보 불일치");
        }

        if (
            record.unit !== "KRW" ||
            record.timezone !== "Asia/Seoul" ||
            record.data_type !== "real"
        ) {
            errors.push("메타데이터 불일치");
        }

        if (auditDateKey(record.retrieved_at) !== record.date) {
            errors.push("KST 날짜 불일치");
        }

        if (screenPrice !== won(record.value)) {
            errors.push("저장값과 화면 가격 불일치");
        }

        if (screenRow?.cells[3]?.textContent !== record.source) {
            errors.push("화면 출처 불일치");
        }

        if (
            screenRow?.cells[4]?.textContent !==
            formatTime(record.retrieved_at)
        ) {
            errors.push("화면 조회 시각 불일치");
        }

    } catch (error) {
        errors.push(error.message);
    }

    return {
        record,
        rawPrice,
        rawText,
        screenPrice,
        errors,
        passed: errors.length === 0
    };
}

// 결과 테이블 표시
function renderAuditRow(result) {
    const row = document.createElement("tr");

    const values = [
        result.record.date,
        result.rawPrice !== null ? won(result.rawPrice) : "—",
        won(result.record.value),
        result.screenPrice,
        result.record.unit,
        result.passed ? "PASS" : "FAIL"
    ];

    values.forEach((value, index) => {
        const cell = document.createElement("td");

        cell.textContent = value;

        if (index === 5) {
            cell.className = result.passed ? "fresh" : "error";
        }

        row.appendChild(cell);
    });

    $("audit-table").appendChild(row);
}

// 원본 데이터 펼쳐 보기
function renderAuditDetail(result) {
    const record = result.record;

    const details = document.createElement("details");
    details.className = "audit-detail";

    const summary = document.createElement("summary");
    summary.textContent = `${record.date} 원본 응답 및 저장 정보`;

    details.appendChild(summary);

    const information = [
        `데이터 출처: ${record.source}`,
        `출처 URL: ${record.source_url}`,
        `저장값: ${won(record.value)}`,
        `단위: ${record.unit}`,
        `출처 시각: ${formatTime(record.source_time)} KST`,
        `조회 시각: ${formatTime(record.retrieved_at)} KST`,
        `기준 시간대: ${record.timezone}`,
        `원본 파일: ${record.raw_file}`,
        `검증 결과: ${result.passed ? "PASS" : "FAIL"}`
    ];

    information.forEach(value => {
        const paragraph = document.createElement("p");
        paragraph.textContent = value;
        details.appendChild(paragraph);
    });

    result.errors.forEach(error => {
        const paragraph = document.createElement("p");
        paragraph.textContent = error;
        paragraph.className = "error";
        details.appendChild(paragraph);
    });

    const pre = document.createElement("pre");

    pre.textContent =
        result.rawText || "원본 응답 조회 실패";

    details.appendChild(pre);
    $("audit-raw").appendChild(details);
}

// 두 날짜 변화량 계산
function auditChange() {
    $("audit-first-price").textContent =
        records.length > 0 ? won(records[0].value) : "—";

    $("audit-second-price").textContent = "—";
    $("audit-calculated-change").textContent = "—";
    $("audit-calculated-rate").textContent = "—";

    if (records.length < 2) {
        showAuditStatus("audit-delta", "PENDING");

        $("audit-change-match").textContent =
            "둘째 날 기록 대기 중";

        return;
    }

    if (
        records.length !== 2 ||
        records[0].date === records[1].date
    ) {
        showAuditStatus("audit-delta", "FAIL");

        $("audit-change-match").textContent =
            "일별 기록 조건 불일치";

        return;
    }

    const first = records[0];
    const second = records[1];

    const difference = second.value - first.value;
    const percent = difference / first.value * 100;

    $("audit-second-price").textContent = won(second.value);
    $("audit-calculated-change").textContent = won(difference);

    $("audit-calculated-rate").textContent =
        percent.toFixed(2) + "%";

    const screenChange =
        $("record-table").rows[1]?.cells[2]?.textContent;

    const expectedSummary =
        `${difference > 0 ? "+" : ""}${won(difference)} ` +
        `(${percent.toFixed(2)}%) · 일별 저장값 비교`;

    const matched =
        screenChange === won(difference) &&
        $("price-change").textContent === expectedSummary;

    showAuditStatus("audit-delta", matched ? "PASS" : "FAIL");

    $("audit-change-match").textContent =
        matched ? "재계산 결과와 화면 일치" : "화면 변화값 불일치";
}

// 전체 Audit 실행
async function runAudit() {
    if (auditBusy) return;

    auditBusy = true;
    $("audit-button").disabled = true;

    $("audit-message").textContent =
        "데이터를 검증하고 있습니다.";

    try {
        $("history-note").textContent = "";

        await loadRecords();

        $("audit-table").replaceChildren();
        $("audit-raw").replaceChildren();

        $("audit-count").textContent =
            records.length + " / 2건";

        if (!records.length) {
            const loadError = $("history-note").textContent;
            const status = loadError ? "FAIL" : "PENDING";

            showAuditStatus("audit-integrity", status);
            showAuditStatus("audit-duplicate", status);

            $("audit-message").textContent =
                loadError || "검증할 실제 기록이 없습니다.";

            auditChange();
            return;
        }

        const dates = records.map(record => record.date);
        const uniqueDates = new Set(dates);

        showAuditStatus(
            "audit-duplicate",
            dates.length === uniqueDates.size
                ? "PASS" : "FAIL"
        );

        const results = [];

        for (const record of records) {
            const result = await auditRecord(record);

            results.push(result);

            renderAuditRow(result);
            renderAuditDetail(result);
        }

        const allPassed = results.every(
            result => result.passed
        );

        showAuditStatus(
            "audit-integrity",
            allPassed ? "PASS" : "FAIL"
        );

        auditChange();

        $("audit-message").textContent = allPassed
            ? "현재 실제 기록의 원본·저장·화면값이 일치합니다."
            : "데이터 불일치 발견. 상세 정보를 확인하세요.";

    } catch (error) {
        showAuditStatus("audit-integrity", "FAIL");
        showAuditStatus("audit-duplicate", "PENDING");
        showAuditStatus("audit-delta", "PENDING");

        $("audit-message").textContent =
            "검증 실행 오류: " + error.message;

    } finally {
        auditBusy = false;
        $("audit-button").disabled = false;
    }
}

// Audit 메뉴 클릭 시 자동 검증
document.querySelector('[data-page="audit"]')
    .addEventListener("click", runAudit);

// 검증 다시 실행 버튼
$("audit-button").addEventListener("click", runAudit);
