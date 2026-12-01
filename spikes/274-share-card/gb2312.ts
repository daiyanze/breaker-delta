/** The 6763 characters of GB 2312 (levels 1 and 2), as code points. */
export function gb2312(): number[] {
  const d = new TextDecoder("gb18030");
  const out: number[] = [];
  for (let h = 0xb0; h <= 0xf7; h++)
    for (let l = 0xa1; l <= 0xfe; l++) {
      if (h === 0xd7 && l > 0xf9) continue;
      out.push(d.decode(new Uint8Array([h, l])).codePointAt(0)!);
    }
  return out;
}
