export function summarizeFileChanges(files) {
  const summary = { total: files.length, added: 0, modified: 0, removed: 0, renamed: 0, other: 0 };
  for (const file of files) {
    if (file.status === "added") summary.added += 1;
    else if (file.status === "modified") summary.modified += 1;
    else if (file.status === "removed") summary.removed += 1;
    else if (file.status === "renamed") summary.renamed += 1;
    else summary.other += 1;
  }
  return summary;
}
