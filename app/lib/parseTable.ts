/**
 * Reads two columns copied from a spreadsheet, or a tab-separated Quizlet export.
 * Returns null when the text isn't a table, so it can be pasted normally.
 */
export function parseTable(text: string): {question: string; answer: string}[] | null {
  if (!text.includes("\t")) return null;

  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const row = rows[rows.length - 1];
    const last = row.length - 1;
    if (quoted) {
      if (char !== '"') row[last] += char;
      else if (text[i + 1] === '"') row[last] += text[++i];
      else quoted = false;
    } else if (char === '"' && row[last] === "" && closesCell(text, i)) quoted = true;
    else if (char === "\t") row.push("");
    else if (char === "\n") rows.push([""]);
    else if (char !== "\r") row[last] += char;
  }

  const cards = rows.map(([question = "", answer = ""]) => ({question: question.trim(), answer: answer.trim()})).filter((card) => card.question && card.answer);
  return cards.length ? cards : null;
}

/** Spreadsheets quote a whole cell. A quote that ends mid-cell is just part of the text. */
function closesCell(text: string, start: number) {
  for (let i = start + 1; i < text.length; i++) {
    if (text[i] !== '"') continue;
    if (text[i + 1] === '"') i++;
    else return i + 1 === text.length || "\t\r\n".includes(text[i + 1]);
  }
  return false;
}
