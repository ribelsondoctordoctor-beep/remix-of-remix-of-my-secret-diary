import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// Exercise the functions shipped in the legacy app, not copies of their rules.
const source = readFileSync("public/legacy/index.html", "utf8");
function section(start: string, end: string) {
  const first = source.indexOf(start);
  const last = source.indexOf(end, first);
  if (first < 0 || last < 0) throw new Error(`Missing legacy function: ${start}`);
  return source.slice(first, last);
}

describe("Legacy privacy regressions", () => {
  it("rejects old navigation results even after returning to the same diary", () => {
    const current = new Function("accountId", "D", "diaryGeneration", `${section("const currentDiary=", "let chan=")};return currentDiary;`)(() => "account-a", { id: "diary-b" }, 4) as (uid: string, id: string, generation: number) => boolean;
    expect(current("account-a", "diary-b", 4)).toBe(true);
    expect(current("account-a", "diary-a", 4)).toBe(false);
    expect(current("account-b", "diary-b", 4)).toBe(false);
    expect(current("account-a", "diary-b", 2)).toBe(false);
  });

  it("purges only exact cache keys owned by the revoked diary", () => {
    const owns = new Function(`${section("function belongsToDiary", "async function purgeDiaryLocal")};return belongsToDiary;`)() as (row: { k: string }, id: string) => boolean;
    for (const k of ["d:a", "participants:a", "offline:manifest:a", "table:a:pages", "file:a/private.txt", "tus-upload:a:audio"]) expect(owns({ k }, "a")).toBe(true);
    for (const k of ["d:another", "file:another/a.txt", "table:another:pages", "participants:another", "home"]) expect(owns({ k }, "a")).toBe(false);
  });

  it("keeps upload recovery metadata bound to the file's destination diary", () => {
    const key = new Function("D", `${section("function tusMetaKey", "async function tusUpload")};return tusMetaKey;`)({ id: "diary-b" }) as (file: { name: string; size: number; lastModified: number; type: string }, diaryId?: string) => string;
    const file = { name: "private.webm", size: 16, lastModified: 1, type: "audio/webm" };
    expect(key(file, "diary-a")).toBe("tus-upload:diary-a:private.webm|16|1|audio/webm");
    expect(key(file)).toBe("tus-upload:diary-b:private.webm|16|1|audio/webm");
  });

  it("pauses and releases modal videos when clearing media", () => {
    document.body.innerHTML = '<div id="modal"><div id="mc"><video src="blob:video"></video><audio src="blob:audio"></audio></div></div>';
    const video = document.querySelector("video");
    const audio = document.querySelector("audio");
    if (!video || !audio) throw new Error("Missing media fixture");
    const pauseVideo = vi.spyOn(video, "pause").mockImplementation(() => {});
    const pauseAudio = vi.spyOn(audio, "pause").mockImplementation(() => {});
    const loadVideo = vi.spyOn(video, "load").mockImplementation(() => {});
    const loadAudio = vi.spyOn(audio, "load").mockImplementation(() => {});
    const revokeObjectURL = vi.fn();
    const urls = new Set(["blob:video", "blob:audio"]);
    const closeAudio = vi.fn();
    const clear = new Function("act", "$", "mediaUrls", "URL", `${section("function clearMedia", "async function signOutSafely")};return clearMedia;`)({ closeAudio }, (selector: string) => document.querySelector(selector), urls, { revokeObjectURL }) as () => void;
    clear();
    expect(pauseVideo).toHaveBeenCalledTimes(1);
    expect(pauseAudio).toHaveBeenCalledTimes(1);
    expect(loadVideo).toHaveBeenCalledTimes(1);
    expect(loadAudio).toHaveBeenCalledTimes(1);
    expect(video.getAttribute("src")).toBeNull();
    expect(audio.getAttribute("src")).toBeNull();
    expect(revokeObjectURL.mock.calls).toEqual([["blob:video"], ["blob:audio"]]);
    expect(urls.size).toBe(0);
    expect(closeAudio).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });

  it("clears playback before displaying the lock screen", () => {
    const calls: string[] = [];
    const lock = new Function("stopRecording", "clearMedia", "pinGate", `${section("function lockApp", "function open()")};return lockApp;`)((save: boolean) => calls.push(`recording:${save}`), () => calls.push("media"), () => calls.push("pin")) as () => void;
    lock();
    expect(calls).toEqual(["recording:true", "media", "pin"]);
  });

  it("cleans dangerous descendants inside unrecognised Word wrappers", () => {
    const sanitize = new Function("DOMParser", `${section("function safeOfficeHtml", "async function openWord")};return safeOfficeHtml;`)(DOMParser) as (html: string) => string;
    const clean = new DOMParser().parseFromString(sanitize('<div><p onclick="attack()">Text<img src="bad" onerror="attack()"></p><script>attack()</script><svg onload="attack()"></svg></div>'), "text/html");
    expect(clean.querySelector("img,script,svg,[onclick],[onerror],[onload]")).toBeNull();
    expect(clean.querySelector("p")?.textContent).toBe("Text");
  });

  it("never selects another account's or an unidentified pending send", () => {
    const filter = new Function(`${section("const ownedQueue=", "const obPut=")};return ownedQueue;`)() as (rows: { id: string; userId?: string }[], uid: string | null) => { id: string }[];
    const rows = [{ id: "mine", userId: "account-a" }, { id: "other", userId: "account-b" }, { id: "legacy" }];
    expect(filter(rows, "account-a").map(row => row.id)).toEqual(["mine"]);
    expect(filter(rows, "account-b").map(row => row.id)).toEqual(["other"]);
    expect(filter(rows, null)).toEqual([]);
  });

  it("stops every microphone track when stopping a recording", () => {
    const stopRecorder = vi.fn();
    const stopFirst = vi.fn();
    const stopSecond = vi.fn();
    const stop = new Function("recorder", "recordingStream", `let recordingRequest=0,recordingSave=true;${section("function stopRecording", "act.rec=")};return stopRecording;`)({ state: "recording", stop: stopRecorder }, { getTracks: () => [{ stop: stopFirst }, { stop: stopSecond }] }) as () => void;
    stop();
    expect(stopRecorder).toHaveBeenCalledTimes(1);
    expect(stopFirst).toHaveBeenCalledTimes(1);
    expect(stopSecond).toHaveBeenCalledTimes(1);
  });
});

describe("Diary deletion recovery", () => {
  function deletionFixture(databaseFails: boolean, storageFails = false) {
    const calls: string[] = [];
    const persist = new Map<string, string>();
    const storageRemove = vi.fn(async () => { calls.push("storage"); return { error: storageFails ? { message: "Storage denied" } : null }; });
    const rpc = vi.fn(async () => { calls.push("database"); return { error: databaseFails ? { message: "RPC failed" } : null }; });
    const storage = { getItem: (key: string) => persist.get(key) ?? null, setItem: (key: string, value: string) => persist.set(key, value), removeItem: (key: string) => persist.delete(key) };
    const sb = { rpc, storage: { from: () => ({ remove: storageRemove }) } };
    const run = new Function("accountId", "deleteJobKey", "sb", "localStorage", "purgeDiaryLocal", "obRefresh", "loadHome", "modal", "esc", "alert", `let deleting=false,flushing=false,D=null;const BUCKET='diary-files';${section("async function runDiaryDeletion", "act.resumeDiaryDeletion=")};return runDiaryDeletion;`)(() => "account-a", () => "delete:account-a", sb, storage, async () => {}, async () => {}, async () => {}, () => {}, (value: unknown) => String(value), () => {}) as (job: { userId: string; diaryId: string; name: string; phase: string; paths: string[] }) => Promise<void>;
    return { run, storageRemove, rpc, calls, persist };
  }

  it("keeps attachments when the diary deletion RPC fails", async () => {
    const fixture = deletionFixture(true);
    await fixture.run({ userId: "account-a", diaryId: "diary", name: "Test", phase: "database", paths: ["diary/audio.webm"] });
    expect(fixture.rpc).toHaveBeenCalledTimes(1);
    expect(fixture.storageRemove).not.toHaveBeenCalled();
  });

  it("only removes attachments after confirmed database deletion", async () => {
    const fixture = deletionFixture(false);
    await fixture.run({ userId: "account-a", diaryId: "diary", name: "Test", phase: "database", paths: ["diary/audio.webm"] });
    expect(fixture.calls).toEqual(["database", "storage"]);
    expect(fixture.storageRemove).toHaveBeenCalledWith(["diary/audio.webm"]);
  });

  it("never resumes another account's deletion job", async () => {
    const fixture = deletionFixture(false);
    await fixture.run({ userId: "account-b", diaryId: "diary", name: "Test", phase: "database", paths: ["diary/audio.webm"] });
    expect(fixture.rpc).not.toHaveBeenCalled();
    expect(fixture.storageRemove).not.toHaveBeenCalled();
  });

  it("retains account-bound cleanup after confirmed deletion but failed storage removal", async () => {
    const fixture = deletionFixture(false, true);
    await fixture.run({ userId: "account-a", diaryId: "diary", name: "Test", phase: "database", paths: ["diary/audio.webm"] });
    expect(fixture.calls).toEqual(["database", "storage"]);
    const pending = fixture.persist.get("delete:account-a");
    expect(pending).toBeDefined();
    expect(JSON.parse(pending ?? "null")).toMatchObject({ userId: "account-a", diaryId: "diary", phase: "storage", paths: ["diary/audio.webm"] });
  });
  it("releases every gallery thumbnail when media is cleared", () => {
    document.body.innerHTML = '<div class="gal-t has-img"><img src="blob:a"></div><div class="gal-t has-img"><img src="blob:b"></div>';
    const revokeObjectURL = vi.fn();
    const urls = new Map([["diary/a.jpg", "blob:a"], ["diary/b.jpg", "blob:b"]]);
    const clear = new Function("thumbUrls", "URL", `let thumbObs=null;${section("function clearThumbs", "async function paintThumb")};return clearThumbs;`)(urls, { revokeObjectURL }) as () => void;
    clear();
    expect(revokeObjectURL.mock.calls).toEqual([["blob:a"], ["blob:b"]]);
    expect(urls.size).toBe(0);
    expect(document.querySelectorAll("img").length).toBe(0);
    expect(document.querySelectorAll(".has-img").length).toBe(0);
    expect(source).toContain("clearMedia=(orig=>function(){clearThumbs();orig()})(clearMedia);");
  });

  it("groups calendar entries by day and ignores moments without a file", () => {
    const S = {
      pages: [{ id: "p1", created_at: "2026-12-08" }, { id: "p2", created_at: "2026-12-08" }, { id: "p3", created_at: "2026-12-01" }],
      reflexos: [{ id: "r1", created_at: "2026-12-01" }],
      chat_messages: [{ created_at: "2026-12-08" }, { created_at: "2026-12-08" }, { created_at: "2026-12-08" }],
      moments: [{ created_at: "2026-12-05", file: { path: "d/a.jpg" } }, { created_at: "2026-12-06", file: null }],
    };
    const index = new Function("S", "ld", `${section("function calIndex", "act.calPrev")};return calIndex;`)(S, (t: string) => t.slice(0, 10)) as () => Record<string, { pages: unknown[]; reflexos: unknown[]; chat: number; moments: unknown[] }>;
    const days = index();
    expect(Object.keys(days).sort()).toEqual(["2026-12-01", "2026-12-05", "2026-12-08"]);
    expect(days["2026-12-08"]).toMatchObject({ chat: 3 });
    expect(days["2026-12-08"]?.pages.length).toBe(2);
    expect(days["2026-12-01"]?.reflexos.length).toBe(1);
    expect(days["2026-12-05"]?.moments.length).toBe(1);
  });
});
