const EXT = /\.(pptx|ppsx|potx)$/i;

/** Returns an error string, or null if the file looks like an OOXML presentation. */
export async function checkFile(file) {
  if (!EXT.test(file.name)) return `"${file.name}" is not a .pptx, .ppsx or .potx file.`;
  if (file.size === 0) return `"${file.name}" is empty.`;
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] !== 0x50 || head[1] !== 0x4b) {
    return `"${file.name}" is not a valid PowerPoint file (not a ZIP package).`;
  }
  return null;
}
