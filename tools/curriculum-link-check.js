const fs = require('node:fs');
const path = require('node:path');

const directory = path.join(__dirname, '../api/_lib/seeds');
const urls = new Set();
for (const name of fs.readdirSync(directory).filter(name => /^curriculum-.*\.json$/.test(name))) {
  const seed = JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8'));
  for (const lesson of seed.lessons ?? []) {
    for (const resource of lesson.resources ?? []) {
      urls.add(resource.url);
    }
    // Practice links (freeCodeCamp's workshops and labs among them) and credits: a dead one is a dead end for a child.
    for (const tier of Object.values(lesson.practice ?? {})) {
      for (const problem of tier ?? []) if (problem && problem.url) urls.add(problem.url);
    }
    for (const credit of lesson.credits ?? []) if (credit && credit.url) urls.add(credit.url);
  }
}

async function main() {
  let failures = 0;
  for (const url of urls) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
      await response.body?.cancel();
      if (response.ok) continue;
      console.error(`HTTP ${response.status} ${url}`);
    } catch (error) {
      console.error(`${error.cause?.message ?? error.message} ${url}`);
    }
    failures++;
  }
  console.log(`${urls.size} curriculum resource URL(s) checked, ${failures} failed.`);
  process.exitCode = failures ? 1 : 0;
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
