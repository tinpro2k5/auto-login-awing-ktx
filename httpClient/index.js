"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
Object.defineProperty(exports, "__esModule", { value: true });
var crypto = require("crypto");
var child_process_1 = require("child_process");
var util_1 = require("util");
var ROUTER_LOGIN_URL = "http://186.186.0.1/login";
var ROUTER_ROOT_URL = "http://186.186.0.1/";
var CHECK_API_URL = "https://ex.login.net.vn/api-connect/check";
var AWING_PORTAL_LOGIN_BASE = "http://v1.awingconnect.vn/login";
var AWING_HARDCODED_SERIAL = "CC:2D:E0:19:00:6C"; // This value is not the same as the gateway MAC nor the BSSID. It comes from the check API response of a real login session and does not change across sessions.
var CONNECTIVITY_TEST_URL = "http://connectivitycheck.gstatic.com/generate_204";
var CONNECTIVITY_TIMEOUT_MS = 3000;
var EXPIRY_TIMEOUT_MS = 8000;
var RENEW_BEFORE_MS = 14 * 60000 + 50000; // 14m50s
var LOOP_SLEEP_MS = 10000;
var AFTER_LOGIN_WAIT_MS = 4000;
var SKIP_CHECK_API = process.env.AWING_SKIP_CHECK_API === "1";
var HTTP_TIMEOUT_MS = 12000;
var HTTP_RETRY_DELAY_MS = 700;
var CHECK_API_TIMEOUT_MS = 8000;
var exec = (0, util_1.promisify)(child_process_1.exec);
function md5Hex(input) {
    return crypto.createHash("md5").update(input, "utf8").digest("hex");
}
function sleep(ms) {
    return new Promise(function (resolve) { return setTimeout(resolve, ms); });
}
function buildDeviceId() {
    return md5Hex("".concat(new Date().toUTCString()).concat(Math.floor(Math.random() * 1000000))).toUpperCase();
}
function toOctalCsv(input) {
    return input
        .split("")
        .map(function (ch) { return ch.charCodeAt(0).toString(8).padStart(3, "0"); })
        .join(",");
}
function toOctalEscape(input) {
    return input
        .split("")
        .map(function (ch) { return "\\".concat(ch.charCodeAt(0).toString(8).padStart(3, "0")); })
        .join("");
}
function normalizeMac(value) {
    return value.replace(/-/g, ":").toUpperCase();
}
function extractSerialFromPortalLoginUrl(portalLoginUrl) {
    var _a;
    try {
        var serial = (_a = new URL(portalLoginUrl).searchParams.get("serial")) === null || _a === void 0 ? void 0 : _a.trim();
        return serial ? normalizeMac(serial) : null;
    }
    catch (_b) {
        return null;
    }
}
function formatPortalLoginUrlForLog(portalLoginUrl) {
    try {
        var u = new URL(portalLoginUrl);
        var params = Array.from(u.searchParams.entries())
            .map(function (_a) {
            var k = _a[0], v = _a[1];
            return "".concat(k, "=").concat(v);
        })
            .join("&");
        return params ? "".concat(u.origin).concat(u.pathname, "?").concat(params) : "".concat(u.origin).concat(u.pathname);
    }
    catch (_a) {
        return portalLoginUrl;
    }
}
function parseJsonSafe(raw) {
    try {
        return JSON.parse(raw);
    }
    catch (_a) {
        // Some gateways return non-standard JSON with raw control chars.
        var sanitized = raw.replace(/[\u0000-\u001f]/g, "");
        return JSON.parse(sanitized);
    }
}
function detectNetwork() {
    return __awaiter(this, void 0, void 0, function () {
        var controller, timer, res, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    controller = new AbortController();
                    timer = setTimeout(function () { return controller.abort(); }, CONNECTIVITY_TIMEOUT_MS);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, fetch(CONNECTIVITY_TEST_URL, {
                            method: "GET",
                            redirect: "manual",
                            signal: controller.signal
                        })];
                case 2:
                    res = _b.sent();
                    if (res.status === 204) {
                        return [2 /*return*/, "ONLINE"];
                    }
                    return [2 /*return*/, "CAPTIVE"];
                case 3:
                    _a = _b.sent();
                    return [2 /*return*/, "ERROR"];
                case 4:
                    clearTimeout(timer);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    });
}
function parseJsonMaybe(raw) {
    var trimmed = raw.trim();
    if (!trimmed)
        return null;
    try {
        return parseJsonSafe(trimmed);
    }
    catch (_a) {
        return null;
    }
}
function getErrorCode(err) {
    var _a, _b, _c, _d, _e, _f;
    return String((_f = (_e = (_c = (_b = (_a = err === null || err === void 0 ? void 0 : err.cause) === null || _a === void 0 ? void 0 : _a.code) !== null && _b !== void 0 ? _b : err === null || err === void 0 ? void 0 : err.code) !== null && _c !== void 0 ? _c : (_d = err === null || err === void 0 ? void 0 : err.cause) === null || _d === void 0 ? void 0 : _d.name) !== null && _e !== void 0 ? _e : err === null || err === void 0 ? void 0 : err.name) !== null && _f !== void 0 ? _f : "");
}
function isTransientNetworkError(err) {
    var code = getErrorCode(err);
    return (code === "ECONNRESET" ||
        code === "ETIMEDOUT" ||
        code === "EAI_AGAIN" ||
        code === "UND_ERR_CONNECT_TIMEOUT" ||
        code === "UND_ERR_SOCKET" ||
        code === "AbortError");
}
function getCookieStore(jar, origin) {
    var store = jar.get(origin);
    if (!store) {
        store = new Map();
        jar.set(origin, store);
    }
    return store;
}
function setCookiesFromResponse(jar, url, res) {
    var _a, _b;
    var origin = new URL(url).origin;
    var store = getCookieStore(jar, origin);
    var all = typeof res.headers.getSetCookie === "function"
        ? res.headers.getSetCookie()
        : (function () {
            var one = res.headers.get("set-cookie");
            return one ? [one] : [];
        })();
    for (var _i = 0, all_1 = all; _i < all_1.length; _i++) {
        var raw = all_1[_i];
        var first = (_b = (_a = raw.split(";")[0]) === null || _a === void 0 ? void 0 : _a.trim()) !== null && _b !== void 0 ? _b : "";
        var eq = first.indexOf("=");
        if (eq <= 0)
            continue;
        var name_1 = first.slice(0, eq).trim();
        var value = first.slice(eq + 1).trim();
        if (!name_1)
            continue;
        store.set(name_1, value);
    }
}
function buildCookieHeader(jar, url) {
    var origin = new URL(url).origin;
    var store = jar.get(origin);
    if (!store || store.size === 0)
        return null;
    return Array.from(store.entries())
        .map(function (_a) {
        var k = _a[0], v = _a[1];
        return "".concat(k, "=").concat(v);
    })
        .join("; ");
}
function fetchWithCookies(url_1, init_1, jar_1) {
    return __awaiter(this, arguments, void 0, function (url, init, jar, timeoutMs) {
        var cookie, headers, controller, timer, res;
        var _a;
        if (timeoutMs === void 0) { timeoutMs = HTTP_TIMEOUT_MS; }
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    cookie = buildCookieHeader(jar, url);
                    headers = new Headers((_a = init.headers) !== null && _a !== void 0 ? _a : {});
                    if (cookie) {
                        headers.set("cookie", cookie);
                    }
                    controller = new AbortController();
                    timer = setTimeout(function () { return controller.abort(); }, timeoutMs);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, , 3, 4]);
                    return [4 /*yield*/, fetch(url, __assign(__assign({}, init), { headers: headers, signal: controller.signal }))];
                case 2:
                    res = _b.sent();
                    setCookiesFromResponse(jar, url, res);
                    return [2 /*return*/, res];
                case 3:
                    clearTimeout(timer);
                    return [7 /*endfinally*/];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function fetchWithCookiesRetry(url_1, init_1, jar_1, label_1, retries_1) {
    return __awaiter(this, arguments, void 0, function (url, init, jar, label, retries, timeoutMs) {
        var attempt, res, err_1;
        if (timeoutMs === void 0) { timeoutMs = HTTP_TIMEOUT_MS; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    attempt = 1;
                    _a.label = 1;
                case 1:
                    if (!(attempt <= retries + 1)) return [3 /*break*/, 10];
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 6, , 9]);
                    return [4 /*yield*/, fetchWithCookies(url, init, jar, timeoutMs)];
                case 3:
                    res = _a.sent();
                    if (!(res.status >= 500 && attempt <= retries)) return [3 /*break*/, 5];
                    console.warn("[HTTP] ".concat(label, " status ").concat(res.status, ", retry ").concat(attempt, "/").concat(retries));
                    return [4 /*yield*/, sleep(HTTP_RETRY_DELAY_MS * attempt)];
                case 4:
                    _a.sent();
                    return [3 /*break*/, 9];
                case 5: return [2 /*return*/, res];
                case 6:
                    err_1 = _a.sent();
                    if (!(attempt <= retries && isTransientNetworkError(err_1))) return [3 /*break*/, 8];
                    console.warn("[HTTP] ".concat(label, " failed (").concat(getErrorCode(err_1), "), retry ").concat(attempt, "/").concat(retries));
                    return [4 /*yield*/, sleep(HTTP_RETRY_DELAY_MS * attempt)];
                case 7:
                    _a.sent();
                    return [3 /*break*/, 9];
                case 8: throw err_1;
                case 9:
                    attempt++;
                    return [3 /*break*/, 1];
                case 10: throw new Error("[HTTP] ".concat(label, " failed after retries"));
            }
        });
    });
}
function getBssidWindows() {
    return __awaiter(this, void 0, void 0, function () {
        var stdout, m, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    _b.trys.push([0, 2, , 3]);
                    return [4 /*yield*/, exec("netsh wlan show interfaces")];
                case 1:
                    stdout = (_b.sent()).stdout;
                    m = stdout.match(/^\s*BSSID\s*:\s*([0-9a-fA-F:-]{17})\s*$/m);
                    if (!m)
                        return [2 /*return*/, null];
                    return [2 /*return*/, normalizeMac(m[1])];
                case 2:
                    _a = _b.sent();
                    return [2 /*return*/, null];
                case 3: return [2 /*return*/];
            }
        });
    });
}
function escapeRegExp(input) {
    return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function getGatewayMacWindows(host) {
    return __awaiter(this, void 0, void 0, function () {
        var hostRe, lineRe, arpOut, stdout, _a, m, stdout, _b, _c;
        return __generator(this, function (_d) {
            switch (_d.label) {
                case 0:
                    _d.trys.push([0, 10, , 11]);
                    hostRe = escapeRegExp(host);
                    lineRe = new RegExp("^\\s*".concat(hostRe, "\\s+([0-9a-fA-F-]{17})\\s+\\w+\\s*$"), "m");
                    arpOut = "";
                    _d.label = 1;
                case 1:
                    _d.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, exec("arp -a ".concat(host))];
                case 2:
                    stdout = (_d.sent()).stdout;
                    arpOut = stdout;
                    return [3 /*break*/, 4];
                case 3:
                    _a = _d.sent();
                    arpOut = "";
                    return [3 /*break*/, 4];
                case 4:
                    m = arpOut.match(lineRe);
                    if (m === null || m === void 0 ? void 0 : m[1]) {
                        return [2 /*return*/, normalizeMac(m[1])];
                    }
                    _d.label = 5;
                case 5:
                    _d.trys.push([5, 8, , 9]);
                    return [4 /*yield*/, exec("ping -n 1 -w 700 ".concat(host))];
                case 6:
                    _d.sent();
                    return [4 /*yield*/, exec("arp -a ".concat(host))];
                case 7:
                    stdout = (_d.sent()).stdout;
                    m = stdout.match(lineRe);
                    if (m === null || m === void 0 ? void 0 : m[1]) {
                        return [2 /*return*/, normalizeMac(m[1])];
                    }
                    return [3 /*break*/, 9];
                case 8:
                    _b = _d.sent();
                    return [2 /*return*/, null];
                case 9: return [2 /*return*/, null];
                case 10:
                    _c = _d.sent();
                    return [2 /*return*/, null];
                case 11: return [2 /*return*/];
            }
        });
    });
}
function checkExpiryByFetch() {
    return __awaiter(this, void 0, void 0, function () {
        var controller, timeout, res, status_1, location_1, _a;
        var _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    controller = new AbortController();
                    timeout = setTimeout(function () { return controller.abort(); }, EXPIRY_TIMEOUT_MS);
                    _c.label = 1;
                case 1:
                    _c.trys.push([1, 3, 4, 5]);
                    return [4 /*yield*/, fetch(ROUTER_ROOT_URL, {
                            method: "GET",
                            redirect: "manual",
                            signal: controller.signal
                        })];
                case 2:
                    res = _c.sent();
                    status_1 = res.status;
                    location_1 = (_b = res.headers.get("location")) !== null && _b !== void 0 ? _b : "";
                    if (status_1 >= 300 && status_1 < 400 && location_1.includes("/status")) {
                        return [2 /*return*/, "ACTIVE"];
                    }
                    return [2 /*return*/, "EXPIRED"];
                case 3:
                    _a = _c.sent();
                    return [2 /*return*/, "EXPIRED"];
                case 4:
                    clearTimeout(timeout);
                    return [7 /*endfinally*/];
                case 5: return [2 /*return*/];
            }
        });
    });
}
function parseWifiInfoFromRouterHtml(html) {
    var m = html.match(/const\s+wifiInfo\s*=\s*(\{[\s\S]*?\})\s*;\s*document\.querySelector/i);
    if (!m) {
        return null;
    }
    // wifiInfo contains octal escapes like "\\012", so avoid strict mode parser.
    var wifiInfo = new Function("return (".concat(m[1], ");"))();
    if (!wifiInfo || typeof wifiInfo !== "object") {
        return null;
    }
    return wifiInfo;
}
function deepFindString(value, predicate) {
    if (typeof value === "string")
        return predicate(value) ? value : null;
    if (Array.isArray(value)) {
        for (var _i = 0, value_1 = value; _i < value_1.length; _i++) {
            var item = value_1[_i];
            var found = deepFindString(item, predicate);
            if (found)
                return found;
        }
        return null;
    }
    if (value && typeof value === "object") {
        for (var _a = 0, _b = Object.values(value); _a < _b.length; _a++) {
            var v = _b[_a];
            var found = deepFindString(v, predicate);
            if (found)
                return found;
        }
    }
    return null;
}
function pickPortalLoginUrl(checkData) {
    var direct = deepFindString(checkData, function (s) { return /https?:\/\/[^\s"']*awingconnect\.vn\/login\?/i.test(s); });
    if (direct)
        return direct;
    return deepFindString(checkData, function (s) { return /https?:\/\/[^\s"']*\/login\?serial=/i.test(s); });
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
    var re = new RegExp("".concat(attr, "\\s*=\\s*[\"']([^\"']*)[\"']"), "i");
    var m = tag.match(re);
    return m ? decodeHtmlAttr(m[1]) : null;
}
function parseAuthForm(contentAuthenForm) {
    var _a, _b, _c, _d, _e;
    var formTag = (_b = (_a = contentAuthenForm.match(/<form\b[^>]*>/i)) === null || _a === void 0 ? void 0 : _a[0]) !== null && _b !== void 0 ? _b : "";
    var action = (_c = getAttr(formTag, "action")) !== null && _c !== void 0 ? _c : ROUTER_LOGIN_URL;
    var fields = {};
    var inputTags = (_d = contentAuthenForm.match(/<input\b[^>]*>/gi)) !== null && _d !== void 0 ? _d : [];
    for (var _i = 0, inputTags_1 = inputTags; _i < inputTags_1.length; _i++) {
        var tag = inputTags_1[_i];
        var name_2 = getAttr(tag, "name");
        if (!name_2)
            continue;
        fields[name_2] = (_e = getAttr(tag, "value")) !== null && _e !== void 0 ? _e : "";
    }
    return { action: action, fields: fields };
}
function findContentAuthenForm(payload) {
    if (!payload || typeof payload !== "object")
        return null;
    var walk = function (value) {
        if (Array.isArray(value)) {
            for (var _i = 0, value_2 = value; _i < value_2.length; _i++) {
                var item = value_2[_i];
                var hit = walk(item);
                if (hit)
                    return hit;
            }
            return null;
        }
        if (value && typeof value === "object") {
            var obj = value;
            var direct = obj["contentAuthenForm"];
            if (typeof direct === "string" && direct.includes("<form") && direct.includes("name=\"password\"")) {
                return direct;
            }
            for (var _a = 0, _b = Object.values(obj); _a < _b.length; _a++) {
                var v = _b[_a];
                var hit = walk(v);
                if (hit)
                    return hit;
            }
        }
        return null;
    };
    return walk(payload);
}
function resolvePortalLoginUrlViaCheckApi(wifiInfo) {
    return __awaiter(this, void 0, void 0, function () {
        var wifiInfoForCheck, deviceId, checkPayload, controller, timer, checkRes, checkText, checkJson;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    wifiInfoForCheck = __assign(__assign({}, wifiInfo), { chap_id: typeof wifiInfo["chap_id"] === "string" ? toOctalCsv(String(wifiInfo["chap_id"])) : wifiInfo["chap_id"], chap_challenge: typeof wifiInfo["chap_challenge"] === "string"
                            ? toOctalCsv(String(wifiInfo["chap_challenge"]))
                            : wifiInfo["chap_challenge"] });
                    deviceId = buildDeviceId();
                    checkPayload = {
                        device: {
                            deviceId: deviceId,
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
                        wifiInfo: __assign(__assign({}, wifiInfoForCheck), { route: "/login", "is-captive": false })
                    };
                    controller = new AbortController();
                    timer = setTimeout(function () { return controller.abort(); }, CHECK_API_TIMEOUT_MS);
                    return [4 /*yield*/, fetch(CHECK_API_URL, {
                            method: "POST",
                            headers: {
                                "content-type": "application/json",
                                referer: "http://186.186.0.1/"
                            },
                            body: JSON.stringify(checkPayload),
                            signal: controller.signal
                        }).finally(function () { return clearTimeout(timer); })];
                case 1:
                    checkRes = _a.sent();
                    return [4 /*yield*/, checkRes.text()];
                case 2:
                    checkText = _a.sent();
                    checkJson = parseJsonSafe(checkText);
                    return [2 /*return*/, pickPortalLoginUrl(checkJson)];
            }
        });
    });
}
function resolvePortalLoginUrlFallback(wifiInfo) {
    return __awaiter(this, void 0, void 0, function () {
        var serialFromHardcoded, serialFromEnv, serialFromEnvNormalized, serialFromBssid, _a, serialFromGateway, _b, serial, clientMacRaw, clientIp, chapIdRaw, chapChallengeRaw, chapIdEsc, chapChallengeEsc, qs;
        var _c, _d, _e, _f, _g, _h, _j;
        return __generator(this, function (_k) {
            switch (_k.label) {
                case 0:
                    serialFromHardcoded = normalizeMac(AWING_HARDCODED_SERIAL);
                    serialFromEnv = (_c = process.env.AWING_SERIAL) === null || _c === void 0 ? void 0 : _c.trim();
                    serialFromEnvNormalized = serialFromEnv ? normalizeMac(serialFromEnv) : null;
                    if (!(serialFromHardcoded || serialFromEnvNormalized)) return [3 /*break*/, 1];
                    _a = null;
                    return [3 /*break*/, 3];
                case 1: return [4 /*yield*/, getBssidWindows()];
                case 2:
                    _a = _k.sent();
                    _k.label = 3;
                case 3:
                    serialFromBssid = _a;
                    if (!(serialFromHardcoded || serialFromEnvNormalized || serialFromBssid)) return [3 /*break*/, 4];
                    _b = null;
                    return [3 /*break*/, 6];
                case 4: return [4 /*yield*/, getGatewayMacWindows("186.186.0.1")];
                case 5:
                    _b = _k.sent();
                    _k.label = 6;
                case 6:
                    serialFromGateway = _b;
                    serial = (_e = (_d = serialFromHardcoded !== null && serialFromHardcoded !== void 0 ? serialFromHardcoded : serialFromEnvNormalized) !== null && _d !== void 0 ? _d : serialFromBssid) !== null && _e !== void 0 ? _e : serialFromGateway;
                    if (!serial) {
                        return [2 /*return*/, null];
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
                    clientMacRaw = String((_f = wifiInfo["mac"]) !== null && _f !== void 0 ? _f : "").trim();
                    clientIp = String((_g = wifiInfo["ip"]) !== null && _g !== void 0 ? _g : "").trim();
                    chapIdRaw = String((_h = wifiInfo["chap_id"]) !== null && _h !== void 0 ? _h : "");
                    chapChallengeRaw = String((_j = wifiInfo["chap_challenge"]) !== null && _j !== void 0 ? _j : "");
                    if (!clientMacRaw || !clientIp || !chapIdRaw || !chapChallengeRaw) {
                        return [2 /*return*/, null];
                    }
                    chapIdEsc = toOctalEscape(chapIdRaw);
                    chapChallengeEsc = toOctalEscape(chapChallengeRaw);
                    qs = new URLSearchParams({
                        serial: serial,
                        client_mac: normalizeMac(clientMacRaw),
                        client_ip: clientIp,
                        userurl: "",
                        login_url: ROUTER_LOGIN_URL,
                        chap_id: chapIdEsc,
                        chap_challenge: chapChallengeEsc
                    });
                    return [2 /*return*/, "".concat(AWING_PORTAL_LOGIN_BASE, "?").concat(qs.toString())];
            }
        });
    });
}
function resolvePortalLoginUrl(wifiInfo) {
    return __awaiter(this, void 0, void 0, function () {
        var viaApi, err_2, code, fallback;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    if (!!SKIP_CHECK_API) return [3 /*break*/, 5];
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, resolvePortalLoginUrlViaCheckApi(wifiInfo)];
                case 2:
                    viaApi = _b.sent();
                    if (viaApi) {
                        console.log("    portal login source: check API");
                        return [2 /*return*/, viaApi];
                    }
                    console.warn("    check API returned no portal URL, trying fallback...");
                    return [3 /*break*/, 4];
                case 3:
                    err_2 = _b.sent();
                    code = ((_a = err_2 === null || err_2 === void 0 ? void 0 : err_2.cause) === null || _a === void 0 ? void 0 : _a.code) || (err_2 === null || err_2 === void 0 ? void 0 : err_2.code) || "";
                    console.warn("    check API failed (".concat(code || "unknown error", "), trying fallback..."));
                    return [3 /*break*/, 4];
                case 4: return [3 /*break*/, 6];
                case 5:
                    console.log("    skip check API (AWING_SKIP_CHECK_API=1), using fallback...");
                    _b.label = 6;
                case 6: return [4 /*yield*/, resolvePortalLoginUrlFallback(wifiInfo)];
                case 7:
                    fallback = _b.sent();
                    if (fallback) {
                        console.log("    portal login source: fallback");
                        return [2 /*return*/, fallback];
                    }
                    throw new Error("Cannot resolve portal login URL (check API failed and fallback serial unavailable). Set AWING_SERIAL=AA:BB:CC:DD:EE:FF");
            }
        });
    });
}
function warmupPortalContext(portalOrigin, portalLoginUrl, jar) {
    return __awaiter(this, void 0, void 0, function () {
        var ts, err_3;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    ts = Date.now();
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, fetchWithCookiesRetry("".concat(portalOrigin, "/translation/vie.json?v=").concat(ts), {
                            method: "GET",
                            redirect: "follow",
                            headers: {
                                referer: portalLoginUrl
                            }
                        }, jar, "Warmup translation", 1, 10000)];
                case 2:
                    _a.sent();
                    return [3 /*break*/, 4];
                case 3:
                    err_3 = _a.sent();
                    console.warn("[HTTP] Warmup translation failed (".concat(getErrorCode(err_3) || "unknown", ")"));
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    });
}
function performLoginOnce() {
    return __awaiter(this, void 0, void 0, function () {
        var jar, routerRes, routerHtml, wifiInfo, chapId, chapChallenge, portalLoginUrl, portalOrigin, callVerify, verify, verifyRes, verifyText, verifyJson, preview, status_2, errCode, contentAuthenForm, _a, action, fields, body, loginRes, state, v2, e_1;
        var _this = this;
        var _b, _c, _d;
        return __generator(this, function (_e) {
            switch (_e.label) {
                case 0:
                    jar = new Map();
                    console.log("[1] GET router login page...");
                    return [4 /*yield*/, fetchWithCookies(ROUTER_LOGIN_URL, {
                            method: "GET",
                            redirect: "follow"
                        }, jar)];
                case 1:
                    routerRes = _e.sent();
                    return [4 /*yield*/, routerRes.text()];
                case 2:
                    routerHtml = _e.sent();
                    wifiInfo = parseWifiInfoFromRouterHtml(routerHtml);
                    if (!wifiInfo) {
                        if (/you are logged in|\/status/i.test(routerHtml)) {
                            console.log("    already online (router says logged in), skip login");
                            return [2 /*return*/, true];
                        }
                        throw new Error("Cannot parse wifiInfo from router login HTML");
                    }
                    chapId = String((_b = wifiInfo["chap_id"]) !== null && _b !== void 0 ? _b : "");
                    chapChallenge = String((_c = wifiInfo["chap_challenge"]) !== null && _c !== void 0 ? _c : "");
                    console.log("    chap_id:", chapId);
                    console.log("    chap_challenge head:", chapChallenge.slice(0, 30));
                    console.log("[2] Resolve portal login URL...");
                    return [4 /*yield*/, resolvePortalLoginUrl(wifiInfo)];
                case 3:
                    portalLoginUrl = _e.sent();
                    console.log("    portal login:", formatPortalLoginUrlForLog(portalLoginUrl));
                    console.log("[3] Open portal login page...");
                    return [4 /*yield*/, fetchWithCookiesRetry(portalLoginUrl, {
                            method: "GET",
                            redirect: "follow",
                            headers: {
                                referer: "http://186.186.0.1/"
                            }
                        }, jar, "Open portal login page", 1, 15000)];
                case 4:
                    _e.sent();
                    console.log("[4] Call Home/VerifyUrl to get contentAuthenForm...");
                    portalOrigin = new URL(portalLoginUrl).origin;
                    return [4 /*yield*/, warmupPortalContext(portalOrigin, portalLoginUrl, jar)];
                case 5:
                    _e.sent();
                    return [4 /*yield*/, sleep(250)];
                case 6:
                    _e.sent();
                    callVerify = function (label) { return __awaiter(_this, void 0, void 0, function () {
                        var res, text, err_4;
                        return __generator(this, function (_a) {
                            switch (_a.label) {
                                case 0:
                                    _a.trys.push([0, 3, , 4]);
                                    return [4 /*yield*/, fetchWithCookiesRetry("".concat(portalOrigin, "/Home/VerifyUrl"), {
                                            method: "POST",
                                            headers: {
                                                accept: "application/json, text/javascript, */*; q=0.01",
                                                "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
                                                origin: portalOrigin,
                                                referer: portalLoginUrl,
                                                "x-requested-with": "XMLHttpRequest"
                                            }
                                        }, jar, label, 2, 15000)];
                                case 1:
                                    res = _a.sent();
                                    return [4 /*yield*/, res.text()];
                                case 2:
                                    text = _a.sent();
                                    return [2 /*return*/, { res: res, text: text, json: parseJsonMaybe(text), errCode: "" }];
                                case 3:
                                    err_4 = _a.sent();
                                    return [2 /*return*/, {
                                            res: null,
                                            text: "",
                                            json: null,
                                            errCode: getErrorCode(err_4) || "unknown"
                                        }];
                                case 4: return [2 /*return*/];
                            }
                        });
                    }); };
                    return [4 /*yield*/, callVerify("Home/VerifyUrl")];
                case 7:
                    verify = _e.sent();
                    verifyRes = verify.res;
                    verifyText = verify.text;
                    verifyJson = verify.json;
                    if (!!verifyJson) return [3 /*break*/, 13];
                    if (verify.errCode) {
                        console.warn("[HTTP] Home/VerifyUrl error (".concat(verify.errCode, "), reloading context..."));
                    }
                    return [4 /*yield*/, sleep(400)];
                case 8:
                    _e.sent();
                    return [4 /*yield*/, fetchWithCookiesRetry(portalLoginUrl, {
                            method: "GET",
                            redirect: "follow",
                            headers: {
                                referer: "http://186.186.0.1/"
                            }
                        }, jar, "Reload portal login page", 1, 12000)];
                case 9:
                    _e.sent();
                    return [4 /*yield*/, warmupPortalContext(portalOrigin, portalLoginUrl, jar)];
                case 10:
                    _e.sent();
                    return [4 /*yield*/, sleep(250)];
                case 11:
                    _e.sent();
                    return [4 /*yield*/, callVerify("Home/VerifyUrl (retry pass)")];
                case 12:
                    verify = _e.sent();
                    verifyRes = verify.res;
                    verifyText = verify.text;
                    verifyJson = verify.json;
                    _e.label = 13;
                case 13:
                    if (!verifyJson) {
                        preview = verifyText.slice(0, 200).replace(/\s+/g, " ");
                        status_2 = (_d = verifyRes === null || verifyRes === void 0 ? void 0 : verifyRes.status) !== null && _d !== void 0 ? _d : 0;
                        errCode = verify.errCode ? " code=".concat(verify.errCode) : "";
                        throw new Error("VerifyUrl did not return valid JSON (status ".concat(status_2).concat(errCode, "). preview: ").concat(preview));
                    }
                    contentAuthenForm = findContentAuthenForm(verifyJson);
                    if (!contentAuthenForm) {
                        throw new Error("Cannot find contentAuthenForm in VerifyUrl response");
                    }
                    _a = parseAuthForm(contentAuthenForm), action = _a.action, fields = _a.fields;
                    if (!fields.username || !fields.password) {
                        throw new Error("contentAuthenForm missing username/password: ".concat(JSON.stringify(fields)));
                    }
                    console.log("    auth form action:", action);
                    console.log("    auth username:", fields.username);
                    console.log("    auth password(hash):", fields.password);
                    console.log("[5] Submit router login form...");
                    body = new URLSearchParams(fields).toString();
                    return [4 /*yield*/, fetchWithCookiesRetry(action, {
                            method: "POST",
                            headers: {
                                "content-type": "application/x-www-form-urlencoded",
                                origin: portalOrigin,
                                referer: "".concat(portalOrigin, "/")
                            },
                            body: body,
                            redirect: "manual"
                        }, jar, "Submit router login form", 1, 10000)];
                case 14:
                    loginRes = _e.sent();
                    console.log("    login POST status:", loginRes.status, "location:", loginRes.headers.get("location"));
                    console.log("[6] Verify connectivity...");
                    return [4 /*yield*/, detectNetwork()];
                case 15:
                    state = _e.sent();
                    console.log("    connectivity state:", state);
                    _e.label = 16;
                case 16:
                    _e.trys.push([16, 18, , 19]);
                    return [4 /*yield*/, fetchWithCookies("http://186.186.0.1/status", {
                            method: "GET",
                            redirect: "manual"
                        }, jar)];
                case 17:
                    v2 = _e.sent();
                    console.log("    /status:", v2.status, "location:", v2.headers.get("location"));
                    return [3 /*break*/, 19];
                case 18:
                    e_1 = _e.sent();
                    console.log("    /status check failed:", e_1);
                    return [3 /*break*/, 19];
                case 19: return [2 /*return*/, state === "ONLINE"];
            }
        });
    });
}
function runLoginFlow() {
    return __awaiter(this, void 0, void 0, function () {
        var attempt, immediate, err_5, after;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    attempt = 1;
                    _a.label = 1;
                case 1:
                    if (!(attempt <= 3)) return [3 /*break*/, 9];
                    console.log("[MAIN] Login attempt ".concat(attempt, "/3"));
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 4, , 5]);
                    return [4 /*yield*/, performLoginOnce()];
                case 3:
                    immediate = _a.sent();
                    if (immediate) {
                        console.log("[MAIN] Internet unlocked successfully");
                        return [2 /*return*/, true];
                    }
                    return [3 /*break*/, 5];
                case 4:
                    err_5 = _a.sent();
                    console.warn("[MAIN] Login flow error:", err_5);
                    return [3 /*break*/, 5];
                case 5: return [4 /*yield*/, sleep(AFTER_LOGIN_WAIT_MS)];
                case 6:
                    _a.sent();
                    return [4 /*yield*/, detectNetwork()];
                case 7:
                    after = _a.sent();
                    if (after === "ONLINE") {
                        console.log("[MAIN] Internet unlocked successfully");
                        return [2 /*return*/, true];
                    }
                    console.warn("[MAIN] Still captive, retrying...");
                    _a.label = 8;
                case 8:
                    attempt++;
                    return [3 /*break*/, 1];
                case 9:
                    console.error("[MAIN] Failed after 3 attempts");
                    return [2 /*return*/, false];
            }
        });
    });
}
function main() {
    return __awaiter(this, void 0, void 0, function () {
        var t0, state, elapsed, remaining, expiry, success, remainingSec, expiry, success, err_6;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    console.log("[MAIN] Starting awing auto-login (httpClient loop mode)");
                    t0 = null;
                    _a.label = 1;
                case 1:
                    if (!true) return [3 /*break*/, 19];
                    _a.label = 2;
                case 2:
                    _a.trys.push([2, 16, , 17]);
                    return [4 /*yield*/, detectNetwork()];
                case 3:
                    state = _a.sent();
                    if (!(state === "ONLINE")) return [3 /*break*/, 11];
                    if (t0 === null) {
                        t0 = Date.now();
                        console.log("[MAIN] Initial online state, timer started");
                    }
                    elapsed = Date.now() - t0;
                    remaining = RENEW_BEFORE_MS - elapsed;
                    if (!(remaining <= 0)) return [3 /*break*/, 9];
                    console.log("[MAIN] 14:50 reached -> checking expiry...");
                    return [4 /*yield*/, checkExpiryByFetch()];
                case 4:
                    expiry = _a.sent();
                    console.log("[EXPIRY] Fetch /login ->", expiry);
                    if (!(expiry === "EXPIRED")) return [3 /*break*/, 6];
                    console.log("[MAIN] Session expired -> login now");
                    return [4 /*yield*/, runLoginFlow()];
                case 5:
                    success = _a.sent();
                    if (success) {
                        t0 = Date.now();
                    }
                    return [3 /*break*/, 8];
                case 6:
                    if (!(expiry === "ACTIVE")) return [3 /*break*/, 8];
                    console.log("[MAIN] Session still active -> wait 5s and recheck");
                    return [4 /*yield*/, sleep(5000)];
                case 7:
                    _a.sent();
                    return [3 /*break*/, 1];
                case 8: return [3 /*break*/, 11];
                case 9:
                    remainingSec = Math.floor(remaining / 1000);
                    console.log("[MAIN] Internet OK, renew in ".concat(remainingSec, "s"));
                    return [4 /*yield*/, sleep(Math.min(60000, remaining))];
                case 10:
                    _a.sent();
                    return [3 /*break*/, 1];
                case 11:
                    if (!(state === "CAPTIVE")) return [3 /*break*/, 15];
                    console.log("[MAIN] Captive detected -> cross-check router session...");
                    return [4 /*yield*/, checkExpiryByFetch()];
                case 12:
                    expiry = _a.sent();
                    if (!(expiry === "EXPIRED")) return [3 /*break*/, 14];
                    return [4 /*yield*/, runLoginFlow()];
                case 13:
                    success = _a.sent();
                    if (success) {
                        t0 = Date.now();
                    }
                    return [3 /*break*/, 15];
                case 14:
                    console.log("[MAIN] Captive probe looks false-positive (".concat(expiry, "), skip login this round"));
                    _a.label = 15;
                case 15:
                    if (state === "ERROR") {
                        console.log("[MAIN] Network check error, will retry...");
                    }
                    return [3 /*break*/, 17];
                case 16:
                    err_6 = _a.sent();
                    console.warn("[MAIN] Loop iteration error:", err_6);
                    return [3 /*break*/, 17];
                case 17: return [4 /*yield*/, sleep(LOOP_SLEEP_MS)];
                case 18:
                    _a.sent();
                    return [3 /*break*/, 1];
                case 19: return [2 /*return*/];
            }
        });
    });
}
main().catch(function (err) {
    console.error("FATAL:", err);
    process.exit(1);
});
