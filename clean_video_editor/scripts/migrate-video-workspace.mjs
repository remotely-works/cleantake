const response = await fetch('http://127.0.0.1:5292/api/projects', { method: 'POST', headers: { 'User-Agent': 'OpenAI File Downloader, XaiImageApiFetch/1.0' } });
const result = await response.json();
if (!response.ok) throw new Error(result.error || 'Workspace migration failed');
const failures = result.imported.filter((item) => item.error);
console.log(JSON.stringify({ imported: result.imported.filter((item) => item.projectId).length, unsupported: result.imported.filter((item) => !item.projectId && !item.error).length, failures }, null, 2));
if (failures.length) process.exitCode = 1;
