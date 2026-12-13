"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseWifiInfoFromRouterHtml = parseWifiInfoFromRouterHtml;
exports.isUsableChapValue = isUsableChapValue;
exports.computeMikrotikChapPassword = computeMikrotikChapPassword;
exports.buildLocalAuthPlan = buildLocalAuthPlan;
exports.extractRouterLoginError = extractRouterLoginError;
exports.resolvePortalLoginUrlFallback = resolvePortalLoginUrlFallback;
const crypto = __importStar(require("crypto"));
const child_process_1 = require("child_process");
const util_1 = require("util");
const ROUTER_LOGIN_URL = "http://186.186.0.1/login";
const ROUTER_ROOT_URL = "http://186.186.0.1/";
const ROUTER_STATUS_URL = "http://186.186.0.1/status";
const CHECK_API_URL = "https://ex.login.net.vn/api-connect/check";
const AWING_PORTAL_LOGIN_BASE = "http://v1.awingconnect.vn/login";
const AWING_HARDCODED_SERIAL = "CC:2D:E0:19:00:6C"; // This value is not the same as the gateway MAC nor the BSSID. It comes from the check API response of a real login session and does not change across sessions.
const LOCAL_AUTH_USERNAME = process.env.AWING_USERNAME?.trim() || "awing15-15";
const LOCAL_AUTH_PASSWORD = process.env.AWING_PASSWORD ?? "Awing15-15@2023";
const LOCAL_AUTH_DST = "http://v1.awingconnect.vn/Success";
const DISABLE_LOCAL_LOGIN = process.env.AWING_DISABLE_LOCAL_LOGIN === "1";
const ENABLE_TRIAL_FALLBACK = process.env.AWING_TRIAL_FALLBACK !== "0";
const CONNECTIVITY_TEST_URL = "http://connectivitycheck.gstatic.com/generate_204";
const CONNECTIVITY_TIMEOUT_MS = 3000;
const EXPIRY_TIMEOUT_MS = 8000;
const RENEW_BEFORE_MS = 14 * 60000 + 50000; // 14m50s
const LOOP_SLEEP_MS = 10000;
const AFTER_LOGIN_WAIT_MS = 4000;
const SKIP_CHECK_API = process.env.AWING_SKIP_CHECK_API === "1";
const HTTP_TIMEOUT_MS = 12000;
const HTTP_RETRY_DELAY_MS = 700;
const CHECK_API_TIMEOUT_MS = 8000;
const exec = (0, util_1.promisify)(child_process_1.exec);
function md5Hex(input) {
    return crypto.createHash("md5").update(input, "utf8").digest("hex");
}
function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}
function buildDeviceId() {
    return md5Hex(`${new Date().toUTCString()}${Math.floor(Math.random() * 1000000)}`).toUpperCase();
}
function toOctalCsv(input) {
    return input
        .split("")
        .map(ch => ch.charCodeAt(0).toString(8).padStart(3, "0"))
        .join(",");
}
function toOctalEscape(input) {
    return input
        .split("")
        .map(ch => `\\${ch.charCodeAt(0).toString(8).padStart(3, "0")}`)
        .join("");
}
function normalizeMac(value) {
    return value.replace(/-/g, ":").toUpperCase();
}
function extractSerialFromPortalLoginUrl(portalLoginUrl) {
    try {
        const serial = new URL(portalLoginUrl).searchParams.get("serial")?.trim();
        return serial ? normalizeMac(serial) : null;
    }
    catch {
        return null;
    }
}
function formatPortalLoginUrlForLog(portalLoginUrl) {
    try {
        const u = new URL(portalLoginUrl);
        const params = Array.from(u.searchParams.entries())
            .map(([k, v]) => `${k}=${v}`)
            .join("&");
        return params ? `${u.origin}${u.pathname}?${params}` : `${u.origin}${u.pathname}`;
    }
    catch {
        return portalLoginUrl;
    }
}
function parseJsonSafe(raw) {
    try {
        return JSON.parse(raw);
    }
    catch {
        // Some gateways return non-standard JSON with raw control chars.
        const sanitized = raw.replace(/[\u0000-\u001f]/g, "");
        return JSON.parse(sanitized);
    }
}
async function detectNetwork() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CONNECTIVITY_TIMEOUT_MS);
    try {
        const res = await fetch(CONNECTIVITY_TEST_URL, {
            method: "GET",
            redirect: "manual",
            signal: controller.signal
        });
        if (res.status === 204) {
            return "ONLINE";
        }
        return "CAPTIVE";
    }
    catch {
        return "ERROR";
    }
    finally {
        clearTimeout(timer);
    }
}
function parseJsonMaybe(raw) {
    const trimmed = raw.trim();
    if (!trimmed)
        return null;
    try {
        return parseJsonSafe(trimmed);
    }
    catch {
        return null;
    }
}
function getErrorCode(err) {
    return String(err?.cause?.code ?? err?.code ?? err?.cause?.name ?? err?.name ?? "");
}
function isTransientNetworkError(err) {
    const code = getErrorCode(err);
    return (code === "ECONNRESET" ||
        code === "ETIMEDOUT" ||
        code === "EAI_AGAIN" ||
        code === "UND_ERR_CONNECT_TIMEOUT" ||
        code === "UND_ERR_SOCKET" ||
        code === "AbortError");
}
function getCookieStore(jar, origin) {
    let store = jar.get(origin);
    if (!store) {
        store = new Map();
        jar.set(origin, store);
    }
    return store;
}
function setCookiesFromResponse(jar, url, res) {
    const origin = new URL(url).origin;
    const store = getCookieStore(jar, origin);
    const all = typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : (() => {
            const one = res.headers.get("set-cookie");
            return one ? [one] : [];
        })();
    for (const raw of all) {
        const first = raw.split(";")[0]?.trim() ?? "";
        const eq = first.indexOf("=");
        if (eq <= 0)
            continue;
        const name = first.slice(0, eq).trim();
        const value = first.slice(eq + 1).trim();
        if (!name)
            continue;
        store.set(name, value);
    }
}
function buildCookieHeader(jar, url) {
    const origin = new URL(url).origin;
    const store = jar.get(origin);
    if (!store || store.size === 0)
        return null;
    return Array.from(store.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
}
async function fetchWithCookies(url, init, jar, timeoutMs = HTTP_TIMEOUT_MS) {
    const cookie = buildCookieHeader(jar, url);
    const headers = new Headers(init.headers ?? {});
    if (cookie) {
        headers.set("cookie", cookie);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { ...init, headers, signal: controller.signal });
        setCookiesFromResponse(jar, url, res);
        return res;
    }
    finally {
        clearTimeout(timer);
    }
}
async function fetchWithCookiesRetry(url, init, jar, label, retries, timeoutMs = HTTP_TIMEOUT_MS) {
    for (let attempt = 1; attempt <= retries + 1; attempt++) {
        try {
            const res = await fetchWithCookies(url, init, jar, timeoutMs);
            if (res.status >= 500 && attempt <= retries) {
                console.warn(`[HTTP] ${label} status ${res.status}, retry ${attempt}/${retries}`);
                await sleep(HTTP_RETRY_DELAY_MS * attempt);
                continue;
            }
            return res;
        }
        catch (err) {
            if (attempt <= retries && isTransientNetworkError(err)) {
                console.warn(`[HTTP] ${label} failed (${getErrorCode(err)}), retry ${attempt}/${retries}`);
                await sleep(HTTP_RETRY_DELAY_MS * attempt);
                continue;
            }
            throw err;
        }
    }
    throw new Error(`[HTTP] ${label} failed after retries`);
}
async function getBssidWindows() {
    try {
        const { stdout } = await exec("netsh wlan show interfaces");
        const m = stdout.match(/^\s*BSSID\s*:\s*([0-9a-fA-F:-]{17})\s*$/m);
        if (!m)
            return null;
        return normalizeMac(m[1]);
    }
    catch {
        return null;
    }
}
function escapeRegExp(input) {
    return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
async function getGatewayMacWindows(host) {
    try {
        const hostRe = escapeRegExp(host);
        const lineRe = new RegExp(`^\\s*${hostRe}\\s+([0-9a-fA-F-]{17})\\s+\\w+\\s*$`, "m");
        let arpOut = "";
        try {
            const { stdout } = await exec(`arp -a ${host}`);
            arpOut = stdout;
        }
        catch {
            arpOut = "";
        }
        let m = arpOut.match(lineRe);
        if (m?.[1]) {
            return normalizeMac(m[1]);
        }
        try {
            await exec(`ping -n 1 -w 700 ${host}`);
            const { stdout } = await exec(`arp -a ${host}`);
            m = stdout.match(lineRe);
            if (m?.[1]) {
                return normalizeMac(m[1]);
            }
        }
        catch {
            return null;
        }
        return null;
    }
    catch {
        return null;
    }
}
async function checkExpiryByFetch() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), EXPIRY_TIMEOUT_MS);
    try {
        const res = await fetch(ROUTER_ROOT_URL, {
            method: "GET",
            redirect: "manual",
            signal: controller.signal
        });
        const status = res.status;
        const location = res.headers.get("location") ?? "";
        if (status >= 300 && status < 400 && location.includes("/status")) {
            return "ACTIVE";
        }
        return "EXPIRED";
    }
    catch {
        return "EXPIRED";
    }
    finally {
        clearTimeout(timeout);
    }
}
function parseWifiInfoFromRouterHtml(html) {
    const m = html.match(/const\s+wifiInfo\s*=\s*(\{[\s\S]*?\})\s*;\s*document\.querySelector/i);
    if (!m) {
        return null;
    }
    // wifiInfo contains octal escapes like "\\012", so avoid strict mode parser.
    const wifiInfo = new Function(`return (${m[1]});`)();
    if (!wifiInfo || typeof wifiInfo !== "object") {
        return null;
    }
    return wifiInfo;
}
function deepFindString(value, predicate) {
    if (typeof value === "string")
        return predicate(value) ? value : null;
    if (Array.isArray(value)) {
        for (const item of value) {
            const found = deepFindString(item, predicate);
            if (found)
                return found;
        }
        return null;
    }
    if (value && typeof value === "object") {
        for (const v of Object.values(value)) {
            const found = deepFindString(v, predicate);
            if (found)
                return found;
        }
    }
    return null;
}
function pickPortalLoginUrl(checkData) {
    const direct = deepFindString(checkData, s => /https?:\/\/[^\s"']*awingconnect\.vn\/login\?/i.test(s));
    if (direct)
        return direct;
    return deepFindString(checkData, s => /https?:\/\/[^\s"']*\/login\?serial=/i.test(s));
}
function decodeHtmlAttr(v) {
    return v
        .replace(/&amp;/g, "&")
        .replace(/&quot;/g, "\"")
        .replace(/&#39;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">");
}
function getAttr(tag, attr) {
    const re = new RegExp(`${attr}\\s*=\\s*["']([^"']*)["']`, "i");
    const m = tag.match(re);
    return m ? decodeHtmlAttr(m[1]) : null;
}
function parseAuthForm(contentAuthenForm) {
    const formTag = contentAuthenForm.match(/<form\b[^>]*>/i)?.[0] ?? "";
    const action = getAttr(formTag, "action") ?? ROUTER_LOGIN_URL;
    const fields = {};
    const inputTags = contentAuthenForm.match(/<input\b[^>]*>/gi) ?? [];
    for (const tag of inputTags) {
        const name = getAttr(tag, "name");
        if (!name)
            continue;
        fields[name] = getAttr(tag, "value") ?? "";
    }
    return { action, fields };
}
function findContentAuthenForm(payload) {
    if (!payload || typeof payload !== "object")
        return null;
    const walk = (value) => {
        if (Array.isArray(value)) {
            for (const item of value) {
                const hit = walk(item);
                if (hit)
                    return hit;
            }
            return null;
        }
        if (value && typeof value === "object") {
            const obj = value;
            const direct = obj["contentAuthenForm"];
            if (typeof direct === "string" && direct.includes("<form") && direct.includes("name=\"password\"")) {
                return direct;
            }
            for (const v of Object.values(obj)) {
                const hit = walk(v);
                if (hit)
                    return hit;
            }
        }
        return null;
    };
    return walk(payload);
}
async function resolvePortalLoginUrlViaCheckApi(wifiInfo) {
    const wifiInfoForCheck = {
        ...wifiInfo,
        chap_id: typeof wifiInfo["chap_id"] === "string" ? toOctalCsv(String(wifiInfo["chap_id"])) : wifiInfo["chap_id"],
        chap_challenge: typeof wifiInfo["chap_challenge"] === "string"
            ? toOctalCsv(String(wifiInfo["chap_challenge"]))
            : wifiInfo["chap_challenge"]
    };
    const deviceId = buildDeviceId();
    const checkPayload = {
        device: {
            deviceId,
            userId: 0,
            deviceName: "MyDevice",
            os: "",
            osVersion: "",
            appVersion: "",
            network: "WiFi",
            type: "",
            status: "",
            createdAt: null,
            updatedAt: null,
            deletedAt: null,
            expiredAt: null
        },
        wifiInfo: {
            ...wifiInfoForCheck,
            route: "/login",
            "is-captive": false
        }
    };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CHECK_API_TIMEOUT_MS);
    const checkRes = await fetch(CHECK_API_URL, {
        method: "POST",
        headers: {
            "content-type": "application/json",
            referer: "http://186.186.0.1/"
        },
        body: JSON.stringify(checkPayload),
        signal: controller.signal
    }).finally(() => clearTimeout(timer));
    const checkText = await checkRes.text();
    const checkJson = parseJsonSafe(checkText);
    return pickPortalLoginUrl(checkJson);
}
function isUsableChapValue(value) {
    // Do NOT call .trim(): chap_id is a raw 0..255 byte and can legitimately be whitespace (e.g. \012 = LF, \040 = space).
    return value.length > 0 && !value.startsWith("$(");
}
function computeMikrotikChapPassword(chapId, plainPassword, chapChallenge) {
    // parseWifiInfoFromRouterHtml decodes MikroTik octal escapes (e.g. \012, \245)
    // into single 0..255 UTF-16 code units, so latin1 preserves the exact raw bytes.
    const chapIdBuf = Buffer.from(chapId, "latin1");
    const passwordBuf = Buffer.from(plainPassword, "utf8");
    const challengeBuf = Buffer.from(chapChallenge, "latin1");
    return crypto
        .createHash("md5")
        .update(Buffer.concat([chapIdBuf, passwordBuf, challengeBuf]))
        .digest("hex");
}
function buildLocalAuthPlan(wifiInfo) {
    const action = String(wifiInfo["link-login-only"] ?? "").trim() || ROUTER_LOGIN_URL;
    const chapId = String(wifiInfo["chap_id"] ?? "");
    const chapChallenge = String(wifiInfo["chap_challenge"] ?? "");
    const useChap = isUsableChapValue(chapId) && isUsableChapValue(chapChallenge);
    const password = useChap
        ? computeMikrotikChapPassword(chapId, LOCAL_AUTH_PASSWORD, chapChallenge)
        : LOCAL_AUTH_PASSWORD;
    return {
        action,
        mode: useChap ? "CHAP" : "PAP",
        fields: {
            username: LOCAL_AUTH_USERNAME,
            password,
            dst: LOCAL_AUTH_DST,
            popup: "false"
        }
    };
}
function extractRouterLoginError(html) {
    const parsed = parseWifiInfoFromRouterHtml(html);
    const err = String(parsed?.["error"] ?? "").trim();
    return err || null;
}
function isPortalInterceptUrl(url) {
    return /adslfail\.viettel\.vn|186\.186\.0\.1\/login/i.test(url);
}
async function verifyUnlocked(jar) {
    const state = await detectNetwork();
    console.log("    connectivity state:", state);
    const routerExpiry = await checkExpiryByFetch();
    console.log("    router session:", routerExpiry);
    try {
        const v2 = await fetchWithCookies(ROUTER_STATUS_URL, {
            method: "GET",
            redirect: "manual"
        }, jar);
        console.log("    /status:", v2.status, "location:", v2.headers.get("location"));
    }
    catch (e) {
        console.log("    /status check failed:", e);
    }
    return state === "ONLINE" || routerExpiry === "ACTIVE";
}
async function submitRouterLoginForm(action, fields, jar, refererOrigin) {
    const body = new URLSearchParams(fields).toString();
    const loginRes = await fetchWithCookiesRetry(action, {
        method: "POST",
        headers: {
            "content-type": "application/x-www-form-urlencoded",
            origin: refererOrigin,
            referer: `${refererOrigin}/`
        },
        body,
        redirect: "manual"
    }, jar, "Submit router login form", 1, 10000);
    const location = loginRes.headers.get("location");
    console.log("    login POST status:", loginRes.status, "location:", location);
    if (loginRes.status >= 200 && loginRes.status < 300) {
        try {
            const loginText = await loginRes.text();
            const routerErr = extractRouterLoginError(loginText);
            if (routerErr) {
                console.warn("    router login error:", routerErr);
            }
        }
        catch {
            // ignore body read error
        }
    }
    return verifyUnlocked(jar);
}
async function resolvePortalLoginUrlFallback(wifiInfo) {
    const serialFromHardcoded = normalizeMac(AWING_HARDCODED_SERIAL);
    const serialFromEnv = process.env.AWING_SERIAL?.trim();
    const serialFromEnvNormalized = serialFromEnv ? normalizeMac(serialFromEnv) : null;
    const serialFromBssid = serialFromHardcoded || serialFromEnvNormalized ? null : await getBssidWindows();
    const serialFromGateway = serialFromHardcoded || serialFromEnvNormalized || serialFromBssid ? null : await getGatewayMacWindows("186.186.0.1");
    const serial = serialFromHardcoded ?? serialFromEnvNormalized ?? serialFromBssid ?? serialFromGateway;
    if (!serial) {
        return null;
    }
    if (serialFromHardcoded) {
        console.log("    fallback serial source: hardcoded");
    }
    else if (serialFromEnvNormalized) {
        console.log("    fallback serial source: AWING_SERIAL env");
    }
    else if (serialFromBssid) {
        console.log("    fallback serial source: Wi-Fi BSSID");
    }
    else if (serialFromGateway) {
        console.log("    fallback serial source: gateway ARP");
    }
    else {
        console.log("    fallback serial source: unknown");
    }
    const clientMacRaw = String(wifiInfo["mac"] ?? "").trim();
    const clientIp = String(wifiInfo["ip"] ?? "").trim();
    const chapIdRaw = String(wifiInfo["chap_id"] ?? "");
    const chapChallengeRaw = String(wifiInfo["chap_challenge"] ?? "");
    if (!clientMacRaw || !clientIp) {
        return null;
    }
    const params = {
        serial,
        client_mac: normalizeMac(clientMacRaw),
        client_ip: clientIp,
        userurl: "",
        login_url: String(wifiInfo["link-login-only"] ?? "").trim() || ROUTER_LOGIN_URL
    };
    if (isUsableChapValue(chapIdRaw) && isUsableChapValue(chapChallengeRaw)) {
        params.chap_id = toOctalEscape(chapIdRaw);
        params.chap_challenge = toOctalEscape(chapChallengeRaw);
    }
    const qs = new URLSearchParams(params);
    return `${AWING_PORTAL_LOGIN_BASE}?${qs.toString()}`;
}
async function resolvePortalLoginUrl(wifiInfo) {
    if (!SKIP_CHECK_API) {
        try {
            const viaApi = await resolvePortalLoginUrlViaCheckApi(wifiInfo);
            if (viaApi) {
                console.log("    portal login source: check API");
                return viaApi;
            }
            console.warn("    check API returned no portal URL, trying fallback...");
        }
        catch (err) {
            const code = err?.cause?.code || err?.code || "";
            console.warn(`    check API failed (${code || "unknown error"}), trying fallback...`);
        }
    }
    else {
        console.log("    skip check API (AWING_SKIP_CHECK_API=1), using fallback...");
    }
    const fallback = await resolvePortalLoginUrlFallback(wifiInfo);
    if (fallback) {
        console.log("    portal login source: fallback");
        return fallback;
    }
    throw new Error("Cannot resolve portal login URL (check API failed and fallback serial unavailable). Set AWING_SERIAL=AA:BB:CC:DD:EE:FF");
}
async function warmupPortalContext(portalOrigin, portalLoginUrl, jar) {
    const ts = Date.now();
    try {
        await fetchWithCookiesRetry(`${portalOrigin}/translation/vie.json?v=${ts}`, {
            method: "GET",
            redirect: "follow",
            headers: {
                referer: portalLoginUrl
            }
        }, jar, "Warmup translation", 1, 10000);
    }
    catch (err) {
        console.warn(`[HTTP] Warmup translation failed (${getErrorCode(err) || "unknown"})`);
    }
}
async function performPortalLogin(wifiInfo, jar) {
    console.log("[2] Resolve portal login URL...");
    const portalLoginUrl = await resolvePortalLoginUrl(wifiInfo);
    console.log("    portal login:", formatPortalLoginUrlForLog(portalLoginUrl));
    console.log("[3] Open portal login page...");
    const portalRes = await fetchWithCookiesRetry(portalLoginUrl, {
        method: "GET",
        redirect: "follow",
        headers: {
            referer: "http://186.186.0.1/"
        }
    }, jar, "Open portal login page", 1, 15000);
    if (isPortalInterceptUrl(portalRes.url)) {
        throw new Error(`Portal login page intercepted/redirected to ${portalRes.url}`);
    }
    console.log("[4] Call Home/VerifyUrl to get contentAuthenForm...");
    const portalOrigin = new URL(portalLoginUrl).origin;
    await warmupPortalContext(portalOrigin, portalLoginUrl, jar);
    await sleep(250);
    const callVerify = async (label) => {
        try {
            const res = await fetchWithCookiesRetry(`${portalOrigin}/Home/VerifyUrl`, {
                method: "POST",
                redirect: "manual",
                headers: {
                    accept: "application/json, text/javascript, */*; q=0.01",
                    "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
                    origin: portalOrigin,
                    referer: portalLoginUrl,
                    "x-requested-with": "XMLHttpRequest"
                }
            }, jar, label, 2, 15000);
            if (res.status >= 300 && res.status < 400) {
                const loc = res.headers.get("location") ?? "";
                return {
                    res,
                    text: "",
                    json: null,
                    errCode: `REDIRECT:${loc || res.status}`
                };
            }
            const text = await res.text();
            return { res, text, json: parseJsonMaybe(text), errCode: "" };
        }
        catch (err) {
            return {
                res: null,
                text: "",
                json: null,
                errCode: getErrorCode(err) || "unknown"
            };
        }
    };
    let verify = await callVerify("Home/VerifyUrl");
    let verifyRes = verify.res;
    let verifyText = verify.text;
    let verifyJson = verify.json;
    if (!verifyJson) {
        if (verify.errCode) {
            console.warn(`[HTTP] Home/VerifyUrl error (${verify.errCode}), reloading context...`);
        }
        await sleep(400);
        const reloadRes = await fetchWithCookiesRetry(portalLoginUrl, {
            method: "GET",
            redirect: "follow",
            headers: {
                referer: "http://186.186.0.1/"
            }
        }, jar, "Reload portal login page", 1, 12000);
        if (isPortalInterceptUrl(reloadRes.url)) {
            throw new Error(`Portal login reload intercepted/redirected to ${reloadRes.url}`);
        }
        await warmupPortalContext(portalOrigin, portalLoginUrl, jar);
        await sleep(250);
        verify = await callVerify("Home/VerifyUrl (retry pass)");
        verifyRes = verify.res;
        verifyText = verify.text;
        verifyJson = verify.json;
    }
    if (!verifyJson) {
        const preview = verifyText.slice(0, 200).replace(/\s+/g, " ");
        const status = verifyRes?.status ?? 0;
        const errCode = verify.errCode ? ` code=${verify.errCode}` : "";
        throw new Error(`VerifyUrl did not return valid JSON (status ${status}${errCode}). preview: ${preview}`);
    }
    const contentAuthenForm = findContentAuthenForm(verifyJson);
    if (!contentAuthenForm) {
        throw new Error("Cannot find contentAuthenForm in VerifyUrl response");
    }
    const { action, fields } = parseAuthForm(contentAuthenForm);
    if (!fields.username || !fields.password) {
        throw new Error(`contentAuthenForm missing username/password: ${JSON.stringify(fields)}`);
    }
    console.log("    auth form action:", action);
    console.log("    auth username:", fields.username);
    console.log("    auth password(hash):", fields.password);
    console.log("[5] Submit router login form (portal)...");
    return submitRouterLoginForm(action, fields, jar, portalOrigin);
}
async function performTrialLogin(wifiInfo, jar) {
    const isTrial = String(wifiInfo["istrial"] ?? "").trim().toLowerCase() === "yes";
    if (!isTrial) {
        return false;
    }
    const macEsc = String(wifiInfo["mac-esc"] ?? "").trim() ||
        encodeURIComponent(String(wifiInfo["mac"] ?? "").trim());
    if (!macEsc) {
        return false;
    }
    const routerAction = String(wifiInfo["link-login-only"] ?? "").trim() || ROUTER_LOGIN_URL;
    const trialUrl = `${routerAction}?username=T-${macEsc}&dst=${encodeURIComponent(ROUTER_STATUS_URL)}`;
    console.log("[FALLBACK] Trying router trial login:", trialUrl);
    const res = await fetchWithCookiesRetry(trialUrl, {
        method: "GET",
        redirect: "manual",
        headers: {
            referer: ROUTER_LOGIN_URL
        }
    }, jar, "Router trial login", 1, 10000);
    console.log("    trial GET status:", res.status, "location:", res.headers.get("location"));
    return verifyUnlocked(jar);
}
async function performLoginOnce() {
    const jar = new Map();
    console.log("[1] GET router login page...");
    const routerRes = await fetchWithCookies(ROUTER_LOGIN_URL, {
        method: "GET",
        redirect: "follow"
    }, jar);
    const routerHtml = await routerRes.text();
    const wifiInfo = parseWifiInfoFromRouterHtml(routerHtml);
    if (!wifiInfo) {
        if (/you are logged in|\/status/i.test(routerHtml)) {
            console.log("    already online (router says logged in), skip login");
            return true;
        }
        throw new Error("Cannot parse wifiInfo from router login HTML");
    }
    const chapId = String(wifiInfo["chap_id"] ?? "");
    const chapChallenge = String(wifiInfo["chap_challenge"] ?? "");
    console.log("    chap_id:", chapId ? `(len=${chapId.length})` : "(empty)");
    console.log("    chap_challenge:", chapChallenge ? `(len=${chapChallenge.length})` : "(empty)");
    if (!DISABLE_LOCAL_LOGIN) {
        const localPlan = buildLocalAuthPlan(wifiInfo);
        console.log(`[2] Local direct MikroTik login (${localPlan.mode})...`);
        console.log("    auth form action:", localPlan.action);
        console.log("    auth username:", localPlan.fields.username);
        try {
            const unlocked = await submitRouterLoginForm(localPlan.action, localPlan.fields, jar, "http://186.186.0.1");
            if (unlocked) {
                console.log(`    local direct login (${localPlan.mode}) succeeded!`);
                return true;
            }
            console.warn("    local direct login did not unlock internet, falling back to portal...");
        }
        catch (err) {
            console.warn("    local direct login failed, falling back to portal:", err);
        }
    }
    else {
        console.log("[2] Local direct login disabled (AWING_DISABLE_LOCAL_LOGIN=1), using portal...");
    }
    try {
        const portalUnlocked = await performPortalLogin(wifiInfo, jar);
        if (portalUnlocked) {
            return true;
        }
    }
    catch (err) {
        console.warn("    portal fallback failed:", err);
        if (!ENABLE_TRIAL_FALLBACK) {
            throw err;
        }
    }
    if (ENABLE_TRIAL_FALLBACK) {
        const trialUnlocked = await performTrialLogin(wifiInfo, jar);
        if (trialUnlocked) {
            console.log("    router trial login succeeded!");
            return true;
        }
    }
    return false;
}
async function runLoginFlow() {
    for (let attempt = 1; attempt <= 3; attempt++) {
        console.log(`[MAIN] Login attempt ${attempt}/3`);
        try {
            const immediate = await performLoginOnce();
            if (immediate) {
                console.log("[MAIN] Internet unlocked successfully");
                return true;
            }
        }
        catch (err) {
            console.warn("[MAIN] Login flow error:", err);
        }
        await sleep(AFTER_LOGIN_WAIT_MS);
        const after = await detectNetwork();
        const routerExpiry = after === "ONLINE" ? "ACTIVE" : await checkExpiryByFetch();
        if (after === "ONLINE" || routerExpiry === "ACTIVE") {
            console.log("[MAIN] Internet unlocked successfully");
            return true;
        }
        console.warn("[MAIN] Still captive, retrying...");
    }
    console.error("[MAIN] Failed after 3 attempts");
    return false;
}
async function main() {
    console.log("[MAIN] Starting awing auto-login (httpClient loop mode)");
    let t0 = null;
    while (true) {
        try {
            const state = await detectNetwork();
            if (state === "ONLINE") {
                if (t0 === null) {
                    t0 = Date.now();
                    console.log("[MAIN] Initial online state, timer started");
                }
                const elapsed = Date.now() - t0;
                const remaining = RENEW_BEFORE_MS - elapsed;
                if (remaining <= 0) {
                    console.log("[MAIN] 14:50 reached -> checking expiry...");
                    const expiry = await checkExpiryByFetch();
                    console.log("[EXPIRY] Fetch /login ->", expiry);
                    if (expiry === "EXPIRED") {
                        console.log("[MAIN] Session expired -> login now");
                        const success = await runLoginFlow();
                        if (success) {
                            t0 = Date.now();
                        }
                    }
                    else if (expiry === "ACTIVE") {
                        console.log("[MAIN] Session still active -> wait 5s and recheck");
                        await sleep(5000);
                        continue;
                    }
                }
                else {
                    const remainingSec = Math.floor(remaining / 1000);
                    console.log(`[MAIN] Internet OK, renew in ${remainingSec}s`);
                    await sleep(Math.min(60000, remaining));
                    continue;
                }
            }
            if (state === "CAPTIVE") {
                console.log("[MAIN] Captive detected -> cross-check router session...");
                const expiry = await checkExpiryByFetch();
                if (expiry === "EXPIRED") {
                    const success = await runLoginFlow();
                    if (success) {
                        t0 = Date.now();
                    }
                }
                else {
                    console.log(`[MAIN] Captive probe looks false-positive (${expiry}), skip login this round`);
                }
            }
            if (state === "ERROR") {
                console.log("[MAIN] Network check error, will retry...");
            }
        }
        catch (err) {
            console.warn("[MAIN] Loop iteration error:", err);
        }
        await sleep(LOOP_SLEEP_MS);
    }
}
if (require.main === module) {
    main().catch(err => {
        console.error("FATAL:", err);
        process.exit(1);
    });
}
