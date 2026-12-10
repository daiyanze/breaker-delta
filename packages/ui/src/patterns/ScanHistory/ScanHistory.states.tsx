/** @jsxImportSource preact */
import { states } from "../../runtime/index.ts";
import { ScanHistory, type ScanHistoryProps, type ScanResult } from "./ScanHistory.tsx";

// Board 22's 48 scans (45 reported, 2 late, 1 missed), the `busy` fixtures'
// failing group (its last four missed), fewer scans than a row, none at all,
// and each language's own text (ADR 0020, section 12).

const scans = (late: readonly number[], missed: readonly number[], count = 48): ScanResult[] =>
  Array.from({ length: count }, (_, i) =>
    late.includes(i) ? "late" : missed.includes(i) ? "missed" : "reported",
  );

const EN: ScanHistoryProps = {
  id: "scans",
  name: "Has it missed scans?",
  note: "The last 48 scans, oldest first.",
  scans: scans([9, 31], [20]),
  label: "The last 48 scans: 45 reported, 2 late, 1 missed",
  legend: { reported: "reported", late: "late", missed: "missed" },
  summary: "45 reported, 2 were late and 1 was missed.",
  empty: "It has not been scanned yet.",
};

export default states(ScanHistory, {
  default: EN,
  failing: {
    ...EN,
    scans: scans([], [44, 45, 46, 47]),
    label: "The last 48 scans: 44 reported, 0 late, 4 missed",
    summary: "44 reported, none was late and 4 were missed.",
  },
  few: {
    ...EN,
    note: "The last 5 scans, oldest first.",
    scans: scans([3], [], 5),
    label: "The last 5 scans: 4 reported, 1 late, 0 missed",
    summary: "4 reported, 1 was late and none was missed.",
  },
  empty: { ...EN, note: "The last scans, oldest first.", scans: [] },
  zh: {
    ...EN,
    name: "它漏过扫描吗？",
    note: "最近 48 次扫描，从早到晚。",
    label: "最近 48 次扫描：45 次正常，2 次迟到，1 次漏掉",
    legend: { reported: "正常", late: "迟到", missed: "漏掉" },
    summary: "45 次正常，2 次迟到，1 次漏掉。",
  },
  ja: {
    ...EN,
    name: "スキャンを逃したか",
    note: "直近 48 回のスキャン、古い順。",
    label: "直近 48 回のスキャン：正常 45 回、遅延 2 回、欠落 1 回",
    legend: { reported: "正常", late: "遅延", missed: "欠落" },
    summary: "正常 45 回、遅延 2 回、欠落 1 回。",
  },
});
