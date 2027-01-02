const API_URL =
    "https://api.upbit.com/v1/ticker?markets=KRW-BTC";

const CACHE_KEY = "market-sentinel:last-good";

const $ = (id) => document.getElementById(id);

let records = [];
let lastGood = null;
let liveState = t04.resetEvaluationState();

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

        const subtitles = {
            overview: "실시간 금융 데이터 모니터링",
            diagnostics: "외부 API 장애 진단 및 복구",
            audit: "데이터 기록 및 무결성 검증"
        };

        $("page-subtitle").textContent = subtitles[button.dataset.page];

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
    auth: "접근 거부: 외부 API 접근 권한을 확인하세요.",
    rate_limit: "호출 제한: 제한 시간이 지난 후 재시도하세요.",
    offline: "오프라인: 네트워크 연결 상태를 확인하세요.",
    schema_error: "스키마 오류: API 응답 형식을 확인하세요.",
    http_error: "HTTP 오류: 외부 서비스 상태를 확인하세요."
};

// HTTP 상태 및 JSON 형식에 따른 오류 분류
async function validateTickerResponse(response) {
    if (response.status === 401 || response.status === 403) {
        throw requestError("auth", "API 접근 거부");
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

// 실시간 캐시와 심사용 일별 JSON을 분리한다. 공식 runFixture도 내부에서
// applySuccessfulReading으로 검증한 뒤 signal_id + KST 날짜로 갱신한다.
function storeLiveTicker(ticker, responseMs) {
    const fetched = new Date().toISOString();
    const reading = {
        signal_id: "upbit.krw-btc",
        normalized_value: ticker.trade_price,
        unit: "KRW",
        source_name: "Upbit Public API",
        source_url: API_URL,
        source_time: new Date(ticker.trade_timestamp).toISOString(),
        fetched_at: fetched,
        record_timezone: "Asia/Seoul",
        record_date: t04.kstDate(fetched)
    };
    try {
        liveState = t04.applySuccessfulReading(liveState, reading);
    } catch {
        throw requestError("schema_error", "실제 조회값 정규화 실패");
    }
    const saved = liveState.current_reading;
    return {
        market: ticker.market,
        value: saved.normalized_value,
        unit: saved.unit,
        source: saved.source_name,
        source_url: saved.source_url,
        source_time: saved.source_time,
        retrieved_at: saved.fetched_at,
        timezone: saved.record_timezone,
        date: saved.record_date,
        response_ms: responseMs,
        data_type: "real"
    };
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

        const record = storeLiveTicker(ticker, Math.round(performance.now() - start));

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

        if (t04.ERROR_CODES.includes(code.toLowerCase())) {
            liveState = t04.applyError(liveState, code.toLowerCase());
        }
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
        changeText.textContent = "이전 수집일 기록 없음";
        changeText.className = "";
    }
}

// 일별 가격 꺾은선 그래프
function drawChart() {
    const canvas = $("price-chart");

    if (!canvas.clientWidth) return;

    const context = canvas.getContext("2d");
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = window.devicePixelRatio || 1;

    canvas.width = width * ratio;
    canvas.height = height * ratio;

    context.scale(ratio, ratio);
    context.clearRect(0, 0, width, height);

    const fontSize = width < 500 ? 12 : Math.min(17, Math.round(width / 55) + 1);
    const font = fontSize + "px 'Segoe UI', sans-serif";
    context.font = font;
    if (!records.length) {
        context.fillStyle = "#94a3b8";
        context.textAlign = "center";
        context.fillText("아직 기록이 없습니다.", width / 2, height / 2);
        $("chart-note").textContent = "";
        return;
    }

    const values = records.map((record) => record.value);

    const low = Math.min(...values);
    const high = Math.max(...values);
    // 가격 구간에 맞춰 1, 2, 5 단위로 눈금을 반올림한다.
    const target = Math.max((high - low) / 3, high * 0.002);
    const magnitude = 10 ** Math.floor(Math.log10(target));
    const step = [1, 2, 5, 10].find(n => n * magnitude >= target) * magnitude;
    const mid = Math.round((low + high) / 2 / step) * step;
    const max = mid + 2 * step;
    const left = Math.ceil(context.measureText(won(max)).width) + 12;
    const right = width - 4;
    const top = 42;
    const bottom = height - 28;
    const plotWidth = right - left;

    context.strokeStyle = "#485469";
    context.fillStyle = "#e0ebf8";
    context.textAlign = "right";
    context.setLineDash([4, 4]);
    for (let i = 0; i <= 4; i++) {
        const y = top + i * (bottom - top) / 4;
        context.fillText(won(Math.round(max - i * step)), left - 12, y + 4);
        context.beginPath();
        context.moveTo(left, y);
        context.lineTo(right, y);
        context.stroke();
    }
    context.setLineDash([]);
    context.strokeStyle = "#bfcfe0";
    context.beginPath();
    context.moveTo(left, top);
    context.lineTo(left, bottom);
    context.lineTo(right, bottom);
    context.stroke();

    const inset = plotWidth / 4;
    const points = records.map((record, index) => ({
        x: records.length === 1
            ? left + plotWidth / 2
            : left + inset + index * (plotWidth - 2 * inset) / (records.length - 1),
        y: top + (max - record.value) / (4 * step) * (bottom - top),
        record
    }));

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

    context.textAlign = "center";
    points.forEach(({ x, y, record }) => {
        context.fillStyle = "#2dd4bf";
        context.beginPath();
        context.arc(x, y, 6, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = "#ccfffa";
        context.lineWidth = 1;
        context.stroke();

        const labelWidth = Math.min(fontSize * 9, plotWidth / records.length - 4);
        context.fillStyle = "#0b111c";
        context.strokeStyle = "#2dd4bf";
        context.beginPath();
        context.roundRect(x - labelWidth / 2, y - 40, labelWidth, 27, 6);
        context.fill();
        context.stroke();
        context.font = "bold " + font;
        context.fillStyle = "#f1f5f9";
        context.fillText(won(record.value), x, y - 22, labelWidth - 8);
        context.font = font;
        context.fillText(record.date, x, height - 6, labelWidth);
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

// Diagnostics는 같은 공식 저장 함수를 사용하되 평가 상태를 메모리에만 둔다.
const fixtureNames = {
    d1a: "normal-d1-a", d1b: "normal-d1-b", d2: "normal-d2",
    timeout: "timeout", denied: "auth-401", rate: "rate-429",
    offline: "offline", schema: "schema-break", recover: "recover-d2"
};
let diagnostic = t04.resetEvaluationState();
let diagnosticBusy = false;
const diagnosticLogs = [];

async function runDiagnostic(testCase) {
    if (diagnosticBusy) return;
    if (testCase === "reset") {
        diagnostic = t04.resetEvaluationState();
        diagnosticLogs.length = 0;
        renderDiagnostic();
        return;
    }

    const name = fixtureNames[testCase];
    if (!name) return;
    diagnosticBusy = true;
    document.querySelectorAll("[data-case]").forEach(button => button.disabled = true);
    try {
        const response = await fetch(`./fixtures/aleph-t04/fixtures/${name}.json`, {
            cache: "no-store"
        });
        if (!response.ok) throw new Error("fixture load");
        const fixture = await response.json();
        if (fixture.fixture_id !== "T04-" + name.toUpperCase() ||
            fixture.contract_version !== "1.1.0") {
            throw new Error("fixture contract");
        }

        // runFixture는 transport와 payload로 판정하며 expected는 읽지 않는다.
        const next = t04.runFixture(diagnostic, fixture);
        if (!t04.validateStatus(next.status)) throw new Error("status");
        diagnostic = next;
        const { freshness, error_code } = next.status;
        diagnosticLogs.unshift(
            `${fixture.fixture_id} | ${freshness.toUpperCase()} | error_code: ${error_code} | 기록 ${next.daily_readings.length}건`
        );
        diagnosticLogs.length = Math.min(20, diagnosticLogs.length);
        renderDiagnostic();
    } catch {
        // 로컬 파일 로딩 실패를 공식 합성 장애로 집계하지 않는다.
        renderDiagnostic();
        $("diag-message").textContent =
            "공식 fixture를 재생하지 못했습니다. 파일 경로와 계약 버전을 확인하세요.";
    } finally {
        diagnosticBusy = false;
    }
}

function renderDiagnostic() {
    const { current_reading: reading, daily_readings: rows, status, last_run: run } = diagnostic;
    const freshness = status?.freshness ?? "idle";
    const code = status?.error_code ?? "none";
    $("diag-status").textContent = freshness.toUpperCase();
    $("diag-status").className = freshness;
    $("diag-last-price").textContent = reading
        ? `${reading.normalized_value} ${reading.unit}` : "—";
    $("diag-last-price").className = freshness === "stale" ? "stale" : "";
    $("diag-last-time").textContent = reading ? formatTime(reading.fetched_at) + " KST" : "—";
    $("diag-error").textContent = code;
    $("diag-count").textContent = rows.length + "건";

    let message = "정상 응답을 먼저 재생하세요.";
    if (freshness === "fresh") message = "합성 정상 응답 수신 및 저장 성공";
    if (freshness === "stale") {
        message = errorActions[code];
        if (run.retry_after_seconds != null) message += ` Retry-After: ${run.retry_after_seconds}초.`;
        message += reading ? " 마지막 정상값 유지 중 (STALE)." : " 저장된 정상값이 없습니다.";
    }
    $("diag-message").textContent = message;

    const current = rows.find(row => row.record_date === reading.record_date &&
        row.signal_id === reading.signal_id);
    const sourceTime = reading?.source_time ? formatTime(reading.source_time) + " KST" : "미제공";
    $("diag-reading").textContent = current
        ? `${reading.source_name} · 출처 시각 ${sourceTime} · ${reading.record_timezone} · ID ${current.record_id}`
        : "";
    const comparison = diagnostic.last_comparison;
    const sign = comparison.direction === "increase" ? "+" : comparison.direction === "decrease" ? "-" : "";
    $("diag-delta").textContent = comparison.state === "comparable"
        ? `합성 전일 대비 ${sign}${comparison.magnitude} ${comparison.unit}` : "";

    const table = $("diag-records");
    table.replaceChildren();
    for (const row of rows) {
        const tr = table.insertRow();
        for (const value of [row.record_date, row.normalized_value, row.unit]) {
            tr.insertCell().textContent = value;
        }
    }
    $("diag-log").replaceChildren(...diagnosticLogs.map(text => {
        const item = document.createElement("li");
        item.textContent = text;
        return item;
    }));
    document.querySelectorAll("[data-case]").forEach(button => {
        button.disabled = button.dataset.case === "recover" && freshness !== "stale";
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

    for (const id of ["audit-calculated-change", "audit-calculated-rate"]) {
        $(id).classList.remove("positive", "negative");
    }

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

    for (const id of ["audit-calculated-change", "audit-calculated-rate"]) {
        $(id).classList.toggle("positive", difference > 0);
        $(id).classList.toggle("negative", difference < 0);
    }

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
