// One item in a column, with the steps it builds on
export interface FeedbackItem {
  id: string;
  text: string;
  harm?: string;
  criterion?: string;
}

export interface FeedbackNote {
  // The id of the item this note is about, or undefined for the column as a whole
  about?: string;
  text: string;
}

// Numbers the items and shows what each group builds on
export function describeItems(items: FeedbackItem[]): string {
  const lines: string[] = [];
  items.forEach((item, i) => {
    const previous = items[i - 1];
    if (item.harm !== undefined && item.harm !== previous?.harm) {
      lines.push(`Harm or opportunity: ${item.harm.trim() || '(not written yet)'}`);
    }
    if (item.criterion !== undefined && (item.criterion !== previous?.criterion || item.harm !== previous?.harm)) {
      lines.push(`Criterion: ${item.criterion.trim() || '(not written yet)'}`);
    }
    lines.push(`#${i + 1} ${item.text}`);
  });
  return lines.join('\n');
}

// The feedback prompts ask for "ALL: ..." and then lines like "#2: ..."
export function parseNotes(lines: string[], items: FeedbackItem[]): FeedbackNote[] {
  const notes: FeedbackNote[] = [];
  for (const line of lines) {
    const match = line.match(/^\W*?(?:all|#\s*(\d+))\W*[:\-–—]\W*\s*(?=\S)/i);
    const text = match ? line.slice(match[0].length) : line;
    const about = match?.[1] ? items[Number(match[1]) - 1]?.id : undefined;
    // An unlabeled line continues the note before it
    if (!match && notes.length > 0) notes[notes.length - 1].text += ` ${text}`;
    else notes.push(about ? { about, text } : { text });
  }
  // Ideas for specific items come first. The note on the whole column would only sit below
  // the empty box and look like it was about that, so it waits until no item has an idea.
  const specific = notes.filter(note => note.about);
  if (specific.length > 0) return specific;
  // With a single item, a note on the column is a note on that item
  if (items.length === 1) return notes.map(note => ({ about: items[0].id, text: note.text }));
  return notes;
}
